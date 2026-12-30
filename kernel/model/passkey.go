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
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/88250/gulu"
	"github.com/gin-gonic/gin"
	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
	"znotes/kernel/lib/filelock"
	"znotes/kernel/lib/logging"
	"znotes/kernel/util"
)

// 通行密钥（WebAuthn Passkey）登录：用设备生物识别（Touch ID、Windows Hello、安卓指纹等）代替访问授权码。
// 工作空间只有一个账户，凭据保存在 conf/passkeys.json，每个凭据绑定注册时的域名（RP ID）。

type Passkey struct {
	ID         string              `json:"id"`
	Name       string              `json:"name"`
	RPID       string              `json:"rpId"`
	Created    int64               `json:"created"`
	LastUsed   int64               `json:"lastUsed"`
	Credential webauthn.Credential `json:"credential"`
}

type passkeyStore struct {
	UserHandle string     `json:"userHandle"`
	Passkeys   []*Passkey `json:"passkeys"`
}

type passkeyCeremony struct {
	session webauthn.SessionData
	rpID    string
	origin  string
	name    string
	expires time.Time
}

var (
	passkeyLock       = sync.Mutex{}
	passkeyCeremonies = map[string]*passkeyCeremony{}
)

const passkeyCeremonyTimeout = 5 * time.Minute

func passkeysPath() string {
	return filepath.Join(util.ConfDir, "passkeys.json")
}

func loadPasskeyStore() (ret *passkeyStore) {
	ret = &passkeyStore{}
	if filelock.IsExist(passkeysPath()) {
		data, err := filelock.ReadFile(passkeysPath())
		if err != nil {
			logging.LogErrorf("read passkeys failed: %s", err)
		} else if err = gulu.JSON.UnmarshalJSON(data, ret); err != nil {
			logging.LogErrorf("unmarshal passkeys failed: %s", err)
			ret = &passkeyStore{}
		}
	}
	if "" == ret.UserHandle {
		handle := make([]byte, 32)
		_, _ = rand.Read(handle)
		ret.UserHandle = base64.RawURLEncoding.EncodeToString(handle)
	}
	return
}

func savePasskeyStore(store *passkeyStore) error {
	data, err := gulu.JSON.MarshalIndentJSON(store, "", "  ")
	if err != nil {
		return err
	}
	if err = os.MkdirAll(filepath.Dir(passkeysPath()), 0755); err != nil {
		return err
	}
	return filelock.WriteFile(passkeysPath(), data)
}

// HasPasskeys 判断工作空间是否已注册通行密钥。
func HasPasskeys() bool {
	passkeyLock.Lock()
	defer passkeyLock.Unlock()
	return 0 < len(loadPasskeyStore().Passkeys)
}

// passkeyUser 实现 webauthn.User，只包含与当前 RP ID 匹配的凭据。
type passkeyUser struct {
	handle      []byte
	credentials []webauthn.Credential
}

func (u *passkeyUser) WebAuthnID() []byte                         { return u.handle }
func (u *passkeyUser) WebAuthnName() string                       { return util.WorkspaceName }
func (u *passkeyUser) WebAuthnDisplayName() string                { return "ZNotes · " + util.WorkspaceName }
func (u *passkeyUser) WebAuthnCredentials() []webauthn.Credential { return u.credentials }

func (store *passkeyStore) user(rpID string) *passkeyUser {
	handle, _ := base64.RawURLEncoding.DecodeString(store.UserHandle)
	ret := &passkeyUser{handle: handle}
	for _, passkey := range store.Passkeys {
		if passkey.RPID == rpID {
			ret.credentials = append(ret.credentials, passkey.Credential)
		}
	}
	return ret
}

// passkeyRelyingParty 根据请求的主机名和来源构造 WebAuthn 依赖方，要求来源与主机名一致且为安全上下文。
func passkeyRelyingParty(c *gin.Context) (ret *webauthn.WebAuthn, rpID, origin string, err error) {
	host := c.Request.Host
	if forwardedHost := c.GetHeader("X-Forwarded-Host"); "" != forwardedHost {
		host = strings.TrimSpace(strings.Split(forwardedHost, ",")[0])
	}
	rpID = host
	if h, _, splitErr := net.SplitHostPort(host); nil == splitErr {
		rpID = h
	}
	rpID = strings.ToLower(strings.Trim(rpID, "[]"))
	if "" == rpID || nil != net.ParseIP(rpID) {
		err = errors.New("passkeys require a domain name")
		return
	}

	origin = c.GetHeader("Origin")
	originURL, parseErr := url.Parse(origin)
	if "" == origin || nil != parseErr || !strings.EqualFold(originURL.Hostname(), rpID) {
		err = errors.New("invalid origin")
		return
	}
	if "https" != originURL.Scheme && !util.IsLocalHostname(rpID) {
		err = errors.New("passkeys require HTTPS")
		return
	}
	origin = originURL.Scheme + "://" + originURL.Host

	ret, err = webauthn.New(&webauthn.Config{
		RPID:          rpID,
		RPDisplayName: "ZNotes",
		RPOrigins:     []string{origin},
	})
	return
}

func newPasskeyCeremony(ceremony *passkeyCeremony) string {
	id := gulu.Rand.String(32)
	now := time.Now()
	for k, v := range passkeyCeremonies {
		if now.After(v.expires) {
			delete(passkeyCeremonies, k)
		}
	}
	ceremony.expires = now.Add(passkeyCeremonyTimeout)
	passkeyCeremonies[id] = ceremony
	return id
}

func takePasskeyCeremony(id string) *passkeyCeremony {
	ret := passkeyCeremonies[id]
	delete(passkeyCeremonies, id)
	if nil == ret || time.Now().After(ret.expires) {
		return nil
	}
	return ret
}

// readPasskeyArg 读取请求中的仪式 ID 和浏览器返回的凭据 JSON。
func readPasskeyArg(c *gin.Context) (ceremonyID string, credential []byte, arg map[string]any, err error) {
	arg = map[string]any{}
	if err = c.ShouldBindJSON(&arg); err != nil {
		return
	}
	ceremonyID, _ = arg["ceremony"].(string)
	if nil == arg["credential"] {
		err = errors.New("missing credential")
		return
	}
	credential, err = gulu.JSON.MarshalJSON(arg["credential"])
	return
}

func passkeyError(ret *gulu.Result, msg string, err error) {
	ret.Code = -1
	ret.Msg = msg
	if nil != err {
		logging.LogWarnf("passkey: %s", err)
	}
}

func PasskeyRegisterBegin(c *gin.Context) {
	ret := gulu.Ret.NewResult()
	defer c.JSON(http.StatusOK, ret)

	arg, ok := util.JsonArg(c, ret)
	if !ok {
		return
	}
	name, _ := arg["name"].(string)
	name = strings.TrimSpace(name)
	if "" == name {
		name = "Passkey"
	}

	rp, rpID, origin, err := passkeyRelyingParty(c)
	if err != nil {
		passkeyError(ret, Conf.Language(333)+" ["+err.Error()+"]", err)
		return
	}

	passkeyLock.Lock()
	defer passkeyLock.Unlock()

	store := loadPasskeyStore()
	if err = savePasskeyStore(store); err != nil { // 确保用户句柄已持久化
		passkeyError(ret, err.Error(), err)
		return
	}
	user := store.user(rpID)
	var exclusions []protocol.CredentialDescriptor
	for _, credential := range user.credentials {
		exclusions = append(exclusions, credential.Descriptor())
	}

	creation, session, err := rp.BeginRegistration(user,
		webauthn.WithAuthenticatorSelection(protocol.AuthenticatorSelection{
			ResidentKey:      protocol.ResidentKeyRequirementRequired,
			UserVerification: protocol.VerificationRequired,
		}),
		webauthn.WithResidentKeyRequirement(protocol.ResidentKeyRequirementRequired),
		webauthn.WithExclusions(exclusions),
		webauthn.WithRegistrationOrigin(origin),
	)
	if err != nil {
		passkeyError(ret, Conf.Language(333)+" ["+err.Error()+"]", err)
		return
	}

	id := newPasskeyCeremony(&passkeyCeremony{session: *session, rpID: rpID, origin: origin, name: name})
	ret.Data = map[string]any{"ceremony": id, "options": creation}
}

func PasskeyRegisterFinish(c *gin.Context) {
	ret := gulu.Ret.NewResult()
	defer c.JSON(http.StatusOK, ret)

	ceremonyID, credentialData, _, err := readPasskeyArg(c)
	if err != nil {
		passkeyError(ret, Conf.Language(333), err)
		return
	}

	rp, rpID, _, err := passkeyRelyingParty(c)
	if err != nil {
		passkeyError(ret, Conf.Language(333)+" ["+err.Error()+"]", err)
		return
	}

	passkeyLock.Lock()
	defer passkeyLock.Unlock()

	ceremony := takePasskeyCeremony(ceremonyID)
	if nil == ceremony || ceremony.rpID != rpID {
		passkeyError(ret, Conf.Language(333), errors.New("registration ceremony expired"))
		return
	}

	parsed, err := protocol.ParseCredentialCreationResponseBytes(credentialData)
	if err != nil {
		passkeyError(ret, Conf.Language(333), err)
		return
	}

	store := loadPasskeyStore()
	credential, err := rp.CreateCredential(store.user(rpID), ceremony.session, parsed)
	if err != nil {
		passkeyError(ret, Conf.Language(333), err)
		return
	}

	now := time.Now().UnixMilli()
	passkey := &Passkey{
		ID:         base64.RawURLEncoding.EncodeToString(credential.ID),
		Name:       ceremony.name,
		RPID:       rpID,
		Created:    now,
		LastUsed:   now,
		Credential: *credential,
	}
	store.Passkeys = append(store.Passkeys, passkey)
	if err = savePasskeyStore(store); err != nil {
		passkeyError(ret, err.Error(), err)
		return
	}
	logging.LogInfof("passkey registered [name=%s, rpId=%s, ip=%s]", passkey.Name, rpID, util.GetRemoteAddr(c.Request))
	ret.Data = map[string]any{"id": passkey.ID}
}

func PasskeyLoginBegin(c *gin.Context) {
	ret := gulu.Ret.NewResult()
	defer c.JSON(http.StatusOK, ret)

	rp, rpID, origin, err := passkeyRelyingParty(c)
	if err != nil {
		passkeyError(ret, Conf.Language(334)+" ["+err.Error()+"]", err)
		return
	}

	passkeyLock.Lock()
	defer passkeyLock.Unlock()

	if 0 == len(loadPasskeyStore().user(rpID).credentials) {
		passkeyError(ret, Conf.Language(334), nil)
		return
	}

	// 使用可发现凭据登录，由系统（钥匙串、Windows Hello、密码管理器）列出可用的通行密钥
	assertion, session, err := rp.BeginDiscoverableLogin(
		webauthn.WithUserVerification(protocol.VerificationRequired),
		webauthn.WithLoginOrigin(origin),
	)
	if err != nil {
		passkeyError(ret, Conf.Language(334), err)
		return
	}

	id := newPasskeyCeremony(&passkeyCeremony{session: *session, rpID: rpID, origin: origin})
	ret.Data = map[string]any{"ceremony": id, "options": assertion}
}

func PasskeyLoginFinish(c *gin.Context) {
	ret := gulu.Ret.NewResult()
	defer c.JSON(http.StatusOK, ret)

	ceremonyID, credentialData, arg, err := readPasskeyArg(c)
	if err != nil {
		passkeyError(ret, Conf.Language(334), err)
		return
	}

	rp, rpID, _, err := passkeyRelyingParty(c)
	if err != nil {
		passkeyError(ret, Conf.Language(334)+" ["+err.Error()+"]", err)
		return
	}

	remoteAddr := util.GetRemoteAddr(c.Request)
	passkeyLock.Lock()
	ceremony := takePasskeyCeremony(ceremonyID)
	if nil == ceremony || ceremony.rpID != rpID {
		passkeyLock.Unlock()
		passkeyError(ret, Conf.Language(334), errors.New("login ceremony expired"))
		return
	}

	parsed, err := protocol.ParseCredentialRequestResponseBytes(credentialData)
	if err != nil {
		passkeyLock.Unlock()
		util.IncWrongAuthCount(remoteAddr)
		passkeyError(ret, Conf.Language(334), err)
		return
	}

	store := loadPasskeyStore()
	user := store.user(rpID)
	credential, err := rp.ValidateDiscoverableLogin(func(rawID, userHandle []byte) (webauthn.User, error) {
		if !bytes.Equal(userHandle, user.handle) {
			return nil, errors.New("unknown user handle")
		}
		return user, nil
	}, ceremony.session, parsed)
	if err != nil {
		passkeyLock.Unlock()
		util.IncWrongAuthCount(remoteAddr)
		logging.LogWarnf("passkey login failed [ip=%s]: %s", remoteAddr, err)
		passkeyError(ret, Conf.Language(334), nil)
		return
	}

	credentialID := base64.RawURLEncoding.EncodeToString(credential.ID)
	for _, passkey := range store.Passkeys {
		if passkey.ID == credentialID && passkey.RPID == rpID {
			passkey.Credential.Authenticator.SignCount = credential.Authenticator.SignCount
			passkey.Credential.Flags = credential.Flags
			passkey.LastUsed = time.Now().UnixMilli()
		}
	}
	if err = savePasskeyStore(store); err != nil {
		logging.LogErrorf("save passkeys failed: %s", err)
	}
	passkeyLock.Unlock()

	rememberMe, _ := arg["rememberMe"].(bool)
	session := util.GetSession(c)
	workspaceSession := util.GetWorkspaceSession(session)
	grantAccessAuth(c, ret, session, workspaceSession, rememberMe, "passkey")
}

func ListPasskeys(c *gin.Context) {
	ret := gulu.Ret.NewResult()
	defer c.JSON(http.StatusOK, ret)

	passkeyLock.Lock()
	defer passkeyLock.Unlock()

	passkeys := []map[string]any{}
	for _, passkey := range loadPasskeyStore().Passkeys {
		passkeys = append(passkeys, map[string]any{
			"id":       passkey.ID,
			"name":     passkey.Name,
			"rpId":     passkey.RPID,
			"created":  passkey.Created,
			"lastUsed": passkey.LastUsed,
		})
	}
	ret.Data = map[string]any{"passkeys": passkeys}
}

func RemovePasskey(c *gin.Context) {
	ret := gulu.Ret.NewResult()
	defer c.JSON(http.StatusOK, ret)

	arg, ok := util.JsonArg(c, ret)
	if !ok {
		return
	}
	id, _ := arg["id"].(string)

	passkeyLock.Lock()
	defer passkeyLock.Unlock()

	store := loadPasskeyStore()
	var passkeys []*Passkey
	for _, passkey := range store.Passkeys {
		if passkey.ID != id {
			passkeys = append(passkeys, passkey)
		}
	}
	store.Passkeys = passkeys
	if err := savePasskeyStore(store); err != nil {
		passkeyError(ret, err.Error(), err)
		return
	}
	logging.LogInfof("passkey removed [id=%s, ip=%s]", id, util.GetRemoteAddr(c.Request))
}
