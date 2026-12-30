// ZNotes
// Copyright (c) 2020-present, b3log.org
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

package model

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"html/template"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/88250/gulu"
	"github.com/gin-gonic/gin"
	"znotes/kernel/lib/filelock"
	"znotes/kernel/lib/logging"
	"znotes/kernel/util"
)

// OAuth 2.1 授权服务器：供 Claude 等 MCP 客户端以「连接器」方式接入。
// 支持动态客户端注册（RFC 7591）、强制 PKCE S256 的授权码模式、刷新令牌轮换，以及授权服务器 / 受保护资源元数据（RFC 8414 / RFC 9728）。
// 授权时用户必须先通过访问授权（锁屏密码或通行密钥），再在授权页确认。访问令牌只保存在内存，刷新令牌以哈希形式保存在 conf/oauth.json。

const (
	oauthAccessTokenTTL  = time.Hour
	oauthRefreshTokenTTL = 90 * 24 * time.Hour
	oauthCodeTTL         = 5 * time.Minute
	oauthConsentTTL      = 10 * time.Minute
	oauthMaxClients      = 200
	OAuthScope           = "znotes"
)

type OAuthClient struct {
	ID           string   `json:"id"`
	SecretHash   string   `json:"secretHash,omitempty"`
	Name         string   `json:"name"`
	RedirectURIs []string `json:"redirectUris"`
	AuthMethod   string   `json:"authMethod"`
	Created      int64    `json:"created"`
}

type OAuthGrant struct {
	ID          string `json:"id"`
	ClientID    string `json:"clientId"`
	RefreshHash string `json:"refreshHash"`
	Created     int64  `json:"created"`
	LastUsed    int64  `json:"lastUsed"`
	Expires     int64  `json:"expires"`
}

type oauthStore struct {
	Clients []*OAuthClient `json:"clients"`
	Grants  []*OAuthGrant  `json:"grants"`
}

type oauthCode struct {
	clientID      string
	redirectURI   string
	codeChallenge string
	expires       time.Time
}

type oauthConsent struct {
	clientID      string
	redirectURI   string
	codeChallenge string
	state         string
	expires       time.Time
}

type oauthAccessToken struct {
	grantID string
	expires time.Time
}

var (
	oauthLock         = sync.Mutex{}
	oauthCodes        = map[string]*oauthCode{}
	oauthConsents     = map[string]*oauthConsent{}
	oauthAccessTokens = map[string]*oauthAccessToken{}
)

func oauthPath() string {
	return filepath.Join(util.ConfDir, "oauth.json")
}

func loadOAuthStore() (ret *oauthStore) {
	ret = &oauthStore{}
	if !filelock.IsExist(oauthPath()) {
		return
	}
	data, err := filelock.ReadFile(oauthPath())
	if err != nil {
		logging.LogErrorf("read oauth store failed: %s", err)
		return
	}
	if err = gulu.JSON.UnmarshalJSON(data, ret); err != nil {
		logging.LogErrorf("unmarshal oauth store failed: %s", err)
		ret = &oauthStore{}
	}
	return
}

func saveOAuthStore(store *oauthStore) error {
	data, err := gulu.JSON.MarshalIndentJSON(store, "", "  ")
	if err != nil {
		return err
	}
	if err = os.MkdirAll(filepath.Dir(oauthPath()), 0755); err != nil {
		return err
	}
	return filelock.WriteFile(oauthPath(), data)
}

func (store *oauthStore) client(id string) *OAuthClient {
	for _, client := range store.Clients {
		if client.ID == id {
			return client
		}
	}
	return nil
}

func oauthRandom(prefix string) string {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return prefix + base64.RawURLEncoding.EncodeToString(b)
}

func oauthHash(value string) string {
	sum := sha256.Sum256([]byte(value))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func oauthEqual(a, b string) bool {
	return 1 == subtle.ConstantTimeCompare([]byte(a), []byte(b))
}

// OAuthBaseURL 返回对外访问的基础地址（考虑反向代理设置的 X-Forwarded-* 头）。
func OAuthBaseURL(c *gin.Context) string {
	scheme := "http"
	if nil != c.Request.TLS {
		scheme = "https"
	}
	if proto := c.GetHeader("X-Forwarded-Proto"); "" != proto {
		scheme = strings.TrimSpace(strings.Split(proto, ",")[0])
	}
	host := c.Request.Host
	if forwardedHost := c.GetHeader("X-Forwarded-Host"); "" != forwardedHost {
		host = strings.TrimSpace(strings.Split(forwardedHost, ",")[0])
	}
	return scheme + "://" + host
}

// ValidateOAuthAccessToken 校验 Bearer 访问令牌。
func ValidateOAuthAccessToken(token string) bool {
	if !strings.HasPrefix(token, "zn_at_") {
		return false
	}
	oauthLock.Lock()
	defer oauthLock.Unlock()

	hash := oauthHash(token)
	accessToken := oauthAccessTokens[hash]
	if nil == accessToken {
		return false
	}
	if time.Now().After(accessToken.expires) {
		delete(oauthAccessTokens, hash)
		return false
	}
	return true
}

func OAuthAuthorizationServerMetadata(c *gin.Context) {
	base := OAuthBaseURL(c)
	c.JSON(http.StatusOK, map[string]any{
		"issuer":                                base,
		"authorization_endpoint":                base + "/oauth/authorize",
		"token_endpoint":                        base + "/oauth/token",
		"registration_endpoint":                 base + "/oauth/register",
		"revocation_endpoint":                   base + "/oauth/revoke",
		"response_types_supported":              []string{"code"},
		"grant_types_supported":                 []string{"authorization_code", "refresh_token"},
		"code_challenge_methods_supported":      []string{"S256"},
		"token_endpoint_auth_methods_supported": []string{"none", "client_secret_post", "client_secret_basic"},
		"scopes_supported":                      []string{OAuthScope},
	})
}

func OAuthProtectedResourceMetadata(c *gin.Context) {
	base := OAuthBaseURL(c)
	c.JSON(http.StatusOK, map[string]any{
		"resource":                 base + "/mcp",
		"authorization_servers":    []string{base},
		"scopes_supported":         []string{OAuthScope},
		"bearer_methods_supported": []string{"header"},
		"resource_name":            "ZNotes",
	})
}

func oauthJSONError(c *gin.Context, status int, code, description string) {
	c.JSON(status, map[string]any{"error": code, "error_description": description})
}

// isValidRedirectURI 只接受 HTTPS 地址和本机回环地址（供桌面客户端使用）。
func isValidRedirectURI(redirectURI string) bool {
	u, err := url.Parse(redirectURI)
	if err != nil || "" != u.Fragment || "" == u.Host {
		return false
	}
	if "https" == u.Scheme {
		return true
	}
	return "http" == u.Scheme && util.IsLocalHostname(u.Hostname())
}

func OAuthRegister(c *gin.Context) {
	arg := map[string]any{}
	if err := c.ShouldBindJSON(&arg); err != nil {
		oauthJSONError(c, http.StatusBadRequest, "invalid_client_metadata", "invalid JSON body")
		return
	}

	var redirectURIs []string
	if uris, ok := arg["redirect_uris"].([]any); ok {
		for _, uri := range uris {
			if s, ok := uri.(string); ok && isValidRedirectURI(s) {
				redirectURIs = append(redirectURIs, s)
			} else {
				oauthJSONError(c, http.StatusBadRequest, "invalid_redirect_uri", "redirect URIs must use HTTPS or a loopback address")
				return
			}
		}
	}
	if 1 > len(redirectURIs) || 10 < len(redirectURIs) {
		oauthJSONError(c, http.StatusBadRequest, "invalid_redirect_uri", "between 1 and 10 redirect URIs are required")
		return
	}

	name, _ := arg["client_name"].(string)
	name = strings.TrimSpace(name)
	if "" == name {
		name = "MCP client"
	}
	if 100 < len([]rune(name)) {
		name = string([]rune(name)[:100])
	}
	authMethod, _ := arg["token_endpoint_auth_method"].(string)
	if "" == authMethod {
		authMethod = "none"
	}
	if "none" != authMethod && "client_secret_post" != authMethod && "client_secret_basic" != authMethod {
		oauthJSONError(c, http.StatusBadRequest, "invalid_client_metadata", "unsupported token_endpoint_auth_method")
		return
	}

	client := &OAuthClient{
		ID:           oauthRandom("zn_client_"),
		Name:         name,
		RedirectURIs: redirectURIs,
		AuthMethod:   authMethod,
		Created:      time.Now().Unix(),
	}
	var secret string
	if "none" != authMethod {
		secret = oauthRandom("zn_secret_")
		client.SecretHash = oauthHash(secret)
	}

	oauthLock.Lock()
	store := loadOAuthStore()
	// 清理一天以上仍未获得授权的客户端，避免公开注册接口导致配置无限增长
	granted := map[string]bool{}
	for _, grant := range store.Grants {
		granted[grant.ClientID] = true
	}
	var clients []*OAuthClient
	for _, existing := range store.Clients {
		if granted[existing.ID] || time.Now().Unix()-existing.Created < 24*60*60 {
			clients = append(clients, existing)
		}
	}
	if oauthMaxClients <= len(clients) {
		oauthLock.Unlock()
		oauthJSONError(c, http.StatusBadRequest, "invalid_client_metadata", "too many registered clients")
		return
	}
	store.Clients = append(clients, client)
	err := saveOAuthStore(store)
	oauthLock.Unlock()
	if err != nil {
		oauthJSONError(c, http.StatusInternalServerError, "server_error", err.Error())
		return
	}

	logging.LogInfof("oauth client registered [name=%s, ip=%s]", name, util.GetRemoteAddr(c.Request))
	ret := map[string]any{
		"client_id":                  client.ID,
		"client_id_issued_at":        client.Created,
		"client_name":                client.Name,
		"redirect_uris":              client.RedirectURIs,
		"grant_types":                []string{"authorization_code", "refresh_token"},
		"response_types":             []string{"code"},
		"token_endpoint_auth_method": authMethod,
		"scope":                      OAuthScope,
	}
	if "" != secret {
		ret["client_secret"] = secret
		ret["client_secret_expires_at"] = 0
	}
	c.JSON(http.StatusCreated, ret)
}

// IsMCPRequestAuthorized 判断 MCP 请求是否已认证：有效的 API 令牌、OAuth 访问令牌或已授权会话。
func IsMCPRequestAuthorized(c *gin.Context) bool {
	if authHeader := c.GetHeader("Authorization"); "" != authHeader {
		token := authHeader
		for _, prefix := range []string{"Bearer ", "bearer ", "Token ", "token "} {
			token = strings.TrimPrefix(token, prefix)
		}
		return ("" != Conf.Api.Token && Conf.Api.Token == token) || ValidateOAuthAccessToken(token)
	}
	return isAccessAuthorized(c)
}

// isAccessAuthorized 判断当前会话是否已通过访问授权（与 CheckAuth 的会话判断保持一致）。
func isAccessAuthorized(c *gin.Context) bool {
	if "" == Conf.AccessAuthCode {
		return util.ZNotesAccessAuthCodeBypass || util.IsLocalHost(c.Request.RemoteAddr) &&
			"" == c.GetHeader("X-Forwarded-For") && "" == c.GetHeader("X-Forwarded-Host")
	}
	session := util.GetSession(c)
	workspaceSession := util.GetWorkspaceSession(session)
	return workspaceSession.AccessAuthCode == Conf.AccessAuthCode
}

func redirectWithParams(c *gin.Context, redirectURI string, params map[string]string) {
	u, err := url.Parse(redirectURI)
	if err != nil {
		c.String(http.StatusBadRequest, "invalid redirect_uri")
		return
	}
	query := u.Query()
	for k, v := range params {
		if "" != v {
			query.Set(k, v)
		}
	}
	u.RawQuery = query.Encode()
	c.Redirect(http.StatusFound, u.String())
}

var oauthConsentTpl = template.Must(template.New("consent").Parse(`<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{.title}}</title>
<link rel="icon" href="/stage/favicon.svg" type="image/svg+xml">
<style>
:root{--bg:#fff;--fg:#202124;--muted:rgba(0,0,0,.6);--card:#f6f7f9;--primary:#3573f0}
@media (prefers-color-scheme:dark){:root{--bg:#1e1e1e;--fg:#c9d1d9;--muted:#9aa0a6;--card:#2a2a2a}}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--fg);font-family:-apple-system,"Helvetica Neue","Segoe UI",sans-serif}
.card{width:min(380px,calc(100vw - 32px));background:var(--card);border-radius:12px;padding:24px;box-sizing:border-box}
h1{font-size:20px;margin:0 0 16px}
p{font-size:14px;line-height:20px;margin:0 0 12px}
.muted{color:var(--muted)}
.client{font-weight:600}
.actions{display:flex;gap:8px;margin-top:20px}
button{flex:1;border:0;border-radius:6px;padding:8px 12px;font-size:14px;cursor:pointer}
.allow{background:var(--primary);color:#fff}
.deny{background:transparent;color:var(--fg);box-shadow:inset 0 0 0 1px var(--muted)}
</style>
</head>
<body>
<form class="card" method="post" action="/oauth/authorize">
<h1>{{.title}}</h1>
<p>{{.request}}</p>
<p class="muted">{{.redirect}}</p>
<input type="hidden" name="consent" value="{{.consent}}">
<div class="actions">
<button class="deny" type="submit" name="decision" value="deny">{{.deny}}</button>
<button class="allow" type="submit" name="decision" value="allow" autofocus>{{.allow}}</button>
</div>
</form>
</body>
</html>`))

func oauthErrorPage(c *gin.Context, msg string) {
	c.Data(http.StatusBadRequest, "text/html; charset=utf-8", []byte("<!DOCTYPE html><meta charset=\"UTF-8\"><p style=\"font-family:sans-serif;padding:24px\">"+
		template.HTMLEscapeString(Conf.Language(344))+"<br><small>"+template.HTMLEscapeString(msg)+"</small></p>"))
}

func OAuthAuthorize(c *gin.Context) {
	clientID := c.Query("client_id")
	redirectURI := c.Query("redirect_uri")

	oauthLock.Lock()
	client := loadOAuthStore().client(clientID)
	oauthLock.Unlock()
	if nil == client {
		oauthErrorPage(c, "unknown client_id")
		return
	}
	if "" == redirectURI && 1 == len(client.RedirectURIs) {
		redirectURI = client.RedirectURIs[0]
	}
	if !gulu.Str.Contains(redirectURI, client.RedirectURIs) {
		oauthErrorPage(c, "redirect_uri is not registered for this client")
		return
	}

	// 从这里开始，错误都回传给已校验的 redirect_uri
	state := c.Query("state")
	if "code" != c.Query("response_type") {
		redirectWithParams(c, redirectURI, map[string]string{"error": "unsupported_response_type", "state": state})
		return
	}
	codeChallenge := c.Query("code_challenge")
	if "S256" != c.Query("code_challenge_method") || 43 > len(codeChallenge) {
		redirectWithParams(c, redirectURI, map[string]string{"error": "invalid_request", "error_description": "PKCE with S256 is required", "state": state})
		return
	}

	if !isAccessAuthorized(c) {
		location := url.URL{Path: "/check-auth"}
		query := url.Values{}
		query.Set("to", c.Request.URL.RequestURI())
		location.RawQuery = query.Encode()
		c.Redirect(http.StatusFound, location.String())
		return
	}

	consentID := oauthRandom("")
	oauthLock.Lock()
	now := time.Now()
	for k, v := range oauthConsents {
		if now.After(v.expires) {
			delete(oauthConsents, k)
		}
	}
	oauthConsents[consentID] = &oauthConsent{clientID: clientID, redirectURI: redirectURI, codeChallenge: codeChallenge, state: state, expires: now.Add(oauthConsentTTL)}
	oauthLock.Unlock()

	redirectHost := redirectURI
	if u, err := url.Parse(redirectURI); nil == err {
		redirectHost = u.Host
	}
	c.Header("X-Frame-Options", "DENY")
	c.Header("Content-Security-Policy", "frame-ancestors 'none'; form-action 'self' "+redirectURIOrigin(redirectURI))
	c.Status(http.StatusOK)
	c.Header("Content-Type", "text/html; charset=utf-8")
	if err := oauthConsentTpl.Execute(c.Writer, map[string]any{
		"title":    Conf.Language(339),
		"request":  strings.ReplaceAll(Conf.Language(340), "${x}", client.Name),
		"redirect": strings.ReplaceAll(Conf.Language(341), "${x}", redirectHost),
		"allow":    Conf.Language(342),
		"deny":     Conf.Language(343),
		"consent":  consentID,
	}); err != nil {
		logging.LogErrorf("render oauth consent failed: %s", err)
	}
}

func redirectURIOrigin(redirectURI string) string {
	if u, err := url.Parse(redirectURI); nil == err {
		return u.Scheme + "://" + u.Host
	}
	return ""
}

func OAuthAuthorizeDecision(c *gin.Context) {
	consentID := c.PostForm("consent")
	oauthLock.Lock()
	consent := oauthConsents[consentID]
	delete(oauthConsents, consentID)
	oauthLock.Unlock()
	if nil == consent || time.Now().After(consent.expires) {
		oauthErrorPage(c, "the authorization request expired")
		return
	}
	if !isAccessAuthorized(c) {
		oauthErrorPage(c, "access authorization is required")
		return
	}

	if "allow" != c.PostForm("decision") {
		redirectWithParams(c, consent.redirectURI, map[string]string{"error": "access_denied", "state": consent.state})
		return
	}

	code := oauthRandom("zn_code_")
	oauthLock.Lock()
	now := time.Now()
	for k, v := range oauthCodes {
		if now.After(v.expires) {
			delete(oauthCodes, k)
		}
	}
	oauthCodes[oauthHash(code)] = &oauthCode{clientID: consent.clientID, redirectURI: consent.redirectURI, codeChallenge: consent.codeChallenge, expires: now.Add(oauthCodeTTL)}
	oauthLock.Unlock()

	logging.LogInfof("oauth authorization granted [client=%s, ip=%s]", consent.clientID, util.GetRemoteAddr(c.Request))
	redirectWithParams(c, consent.redirectURI, map[string]string{"code": code, "state": consent.state})
}

// authenticateOAuthClient 校验令牌端点的客户端身份，公开客户端只需 client_id。
func authenticateOAuthClient(c *gin.Context, store *oauthStore) *OAuthClient {
	clientID, secret, basic := c.Request.BasicAuth()
	if !basic {
		clientID = c.PostForm("client_id")
		secret = c.PostForm("client_secret")
	} else {
		clientID, _ = url.QueryUnescape(clientID)
		secret, _ = url.QueryUnescape(secret)
	}
	client := store.client(clientID)
	if nil == client {
		return nil
	}
	if "none" != client.AuthMethod && !oauthEqual(client.SecretHash, oauthHash(secret)) {
		return nil
	}
	return client
}

func issueOAuthTokens(c *gin.Context, store *oauthStore, grant *OAuthGrant) {
	refreshToken := oauthRandom("zn_rt_")
	accessToken := oauthRandom("zn_at_")
	now := time.Now()
	grant.RefreshHash = oauthHash(refreshToken)
	grant.LastUsed = now.Unix()
	grant.Expires = now.Add(oauthRefreshTokenTTL).Unix()
	if err := saveOAuthStore(store); err != nil {
		oauthJSONError(c, http.StatusInternalServerError, "server_error", err.Error())
		return
	}
	for k, v := range oauthAccessTokens {
		if now.After(v.expires) {
			delete(oauthAccessTokens, k)
		}
	}
	oauthAccessTokens[oauthHash(accessToken)] = &oauthAccessToken{grantID: grant.ID, expires: now.Add(oauthAccessTokenTTL)}

	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, map[string]any{
		"access_token":  accessToken,
		"token_type":    "Bearer",
		"expires_in":    int(oauthAccessTokenTTL.Seconds()),
		"refresh_token": refreshToken,
		"scope":         OAuthScope,
	})
}

func OAuthToken(c *gin.Context) {
	oauthLock.Lock()
	defer oauthLock.Unlock()

	store := loadOAuthStore()
	client := authenticateOAuthClient(c, store)
	if nil == client {
		oauthJSONError(c, http.StatusUnauthorized, "invalid_client", "unknown client or bad credentials")
		return
	}

	switch c.PostForm("grant_type") {
	case "authorization_code":
		codeHash := oauthHash(c.PostForm("code"))
		code := oauthCodes[codeHash]
		delete(oauthCodes, codeHash)
		if nil == code || time.Now().After(code.expires) || code.clientID != client.ID {
			oauthJSONError(c, http.StatusBadRequest, "invalid_grant", "invalid or expired authorization code")
			return
		}
		if redirectURI := c.PostForm("redirect_uri"); "" != redirectURI && redirectURI != code.redirectURI {
			oauthJSONError(c, http.StatusBadRequest, "invalid_grant", "redirect_uri mismatch")
			return
		}
		verifier := c.PostForm("code_verifier")
		sum := sha256.Sum256([]byte(verifier))
		if 43 > len(verifier) || !oauthEqual(base64.RawURLEncoding.EncodeToString(sum[:]), code.codeChallenge) {
			oauthJSONError(c, http.StatusBadRequest, "invalid_grant", "PKCE verification failed")
			return
		}

		grant := &OAuthGrant{ID: oauthRandom(""), ClientID: client.ID, Created: time.Now().Unix()}
		store.Grants = append(store.Grants, grant)
		issueOAuthTokens(c, store, grant)
	case "refresh_token":
		refreshHash := oauthHash(c.PostForm("refresh_token"))
		var grant *OAuthGrant
		for _, g := range store.Grants {
			if g.ClientID == client.ID && oauthEqual(g.RefreshHash, refreshHash) {
				grant = g
				break
			}
		}
		if nil == grant || time.Now().Unix() > grant.Expires {
			oauthJSONError(c, http.StatusBadRequest, "invalid_grant", "invalid or expired refresh token")
			return
		}
		issueOAuthTokens(c, store, grant)
	default:
		oauthJSONError(c, http.StatusBadRequest, "unsupported_grant_type", "only authorization_code and refresh_token are supported")
	}
}

func OAuthRevoke(c *gin.Context) {
	token := c.PostForm("token")
	hash := oauthHash(token)

	oauthLock.Lock()
	defer oauthLock.Unlock()

	if accessToken := oauthAccessTokens[hash]; nil != accessToken {
		delete(oauthAccessTokens, hash)
	}
	store := loadOAuthStore()
	var grants []*OAuthGrant
	for _, grant := range store.Grants {
		if !oauthEqual(grant.RefreshHash, hash) {
			grants = append(grants, grant)
		} else {
			revokeGrantAccessTokens(grant.ID)
		}
	}
	if len(grants) != len(store.Grants) {
		store.Grants = grants
		_ = saveOAuthStore(store)
	}
	c.Status(http.StatusOK)
}

func revokeGrantAccessTokens(grantID string) {
	for k, v := range oauthAccessTokens {
		if v.grantID == grantID {
			delete(oauthAccessTokens, k)
		}
	}
}

// ListOAuthGrants 列出已授权的应用，供设置界面管理。
func ListOAuthGrants(c *gin.Context) {
	ret := gulu.Ret.NewResult()
	defer c.JSON(http.StatusOK, ret)

	oauthLock.Lock()
	defer oauthLock.Unlock()

	store := loadOAuthStore()
	now := time.Now().Unix()
	grants := []map[string]any{}
	for _, grant := range store.Grants {
		if now > grant.Expires {
			continue
		}
		name := "MCP client"
		if client := store.client(grant.ClientID); nil != client {
			name = client.Name
		}
		grants = append(grants, map[string]any{
			"id":       grant.ID,
			"name":     name,
			"created":  grant.Created * 1000,
			"lastUsed": grant.LastUsed * 1000,
		})
	}
	sort.Slice(grants, func(i, j int) bool { return grants[i]["lastUsed"].(int64) > grants[j]["lastUsed"].(int64) })
	ret.Data = map[string]any{"grants": grants, "mcpURL": OAuthBaseURL(c) + "/mcp"}
}

func RevokeOAuthGrant(c *gin.Context) {
	ret := gulu.Ret.NewResult()
	defer c.JSON(http.StatusOK, ret)

	arg, ok := util.JsonArg(c, ret)
	if !ok {
		return
	}
	id, _ := arg["id"].(string)

	oauthLock.Lock()
	defer oauthLock.Unlock()

	store := loadOAuthStore()
	var grants []*OAuthGrant
	for _, grant := range store.Grants {
		if grant.ID == id {
			revokeGrantAccessTokens(grant.ID)
			continue
		}
		grants = append(grants, grant)
	}
	store.Grants = grants
	if err := saveOAuthStore(store); err != nil {
		ret.Code = -1
		ret.Msg = err.Error()
		return
	}
	logging.LogInfof("oauth grant revoked [id=%s, ip=%s]", id, util.GetRemoteAddr(c.Request))
}
