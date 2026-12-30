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

package util

import (
	"net"
	"strings"
	"sync"
	"time"

	"github.com/88250/gulu"
	ginSessions "github.com/gin-contrib/sessions"
	"github.com/gin-gonic/gin"
	"znotes/kernel/lib/logging"
)

// 访问授权失败计数：按来源 IP 统计，避免公网上他人的错误尝试让所有访问者都必须输入验证码；同时保留一个较高阈值的全局计数，
// 防止通过伪造 X-Forwarded-For 绕过验证码。计数在最后一次失败 15 分钟后自动过期。
const (
	wrongAuthIPThreshold     = 3
	wrongAuthGlobalThreshold = 30
	wrongAuthWindow          = 15 * time.Minute
)

type wrongAuthRecord struct {
	count int
	last  time.Time
}

var (
	wrongAuthLock    = sync.Mutex{}
	wrongAuthRecords = map[string]*wrongAuthRecord{}
	wrongAuthGlobal  = &wrongAuthRecord{}
)

// wrongAuthKey 去掉端口，使同一来源的不同连接计入同一条记录。
func wrongAuthKey(ip string) string {
	if host, _, err := net.SplitHostPort(ip); nil == err {
		return host
	}
	return ip
}

func wrongAuthCount(record *wrongAuthRecord, now time.Time) int {
	if nil == record || now.Sub(record.last) > wrongAuthWindow {
		return 0
	}
	return record.count
}

// NeedCaptcha 判断来自 ip 的访问授权请求是否需要验证码。
func NeedCaptcha(ip string) bool {
	wrongAuthLock.Lock()
	defer wrongAuthLock.Unlock()

	now := time.Now()
	return wrongAuthIPThreshold < wrongAuthCount(wrongAuthRecords[wrongAuthKey(ip)], now) ||
		wrongAuthGlobalThreshold < wrongAuthCount(wrongAuthGlobal, now)
}

// IncWrongAuthCount 记录一次来自 ip 的访问授权失败。
func IncWrongAuthCount(ip string) {
	wrongAuthLock.Lock()
	defer wrongAuthLock.Unlock()

	now := time.Now()
	for k, record := range wrongAuthRecords {
		if now.Sub(record.last) > wrongAuthWindow {
			delete(wrongAuthRecords, k)
		}
	}

	ip = wrongAuthKey(ip)
	record := wrongAuthRecords[ip]
	if nil == record {
		record = &wrongAuthRecord{}
		wrongAuthRecords[ip] = record
	}
	record.count = wrongAuthCount(record, now) + 1
	record.last = now
	wrongAuthGlobal.count = wrongAuthCount(wrongAuthGlobal, now) + 1
	wrongAuthGlobal.last = now
}

// ResetWrongAuthCount 在来自 ip 的访问授权成功后清除其失败计数。
func ResetWrongAuthCount(ip string) {
	wrongAuthLock.Lock()
	defer wrongAuthLock.Unlock()

	delete(wrongAuthRecords, wrongAuthKey(ip))
	wrongAuthGlobal.count = 0
}

// SessionData represents the session.
type SessionData struct {
	Workspaces map[string]*WorkspaceSession // <WorkspacePath, WorkspaceSession>
}

type WorkspaceSession struct {
	AccessAuthCode string
	Captcha        string
}

func (sd *SessionData) Clear(c *gin.Context) {
	session := ginSessions.Default(c)
	session.Delete("data")
	if err := session.Save(); err != nil {
		logging.LogErrorf("clear session failed: %v", err)
	}
}

// Save saves the current session of the specified context.
func (sd *SessionData) Save(c *gin.Context) error {
	session := ginSessions.Default(c)
	sessionDataBytes, err := gulu.JSON.MarshalJSON(sd)
	if err != nil {
		return err
	}
	session.Set("data", string(sessionDataBytes))
	return session.Save()
}

// GetSession returns session of the specified context.
func GetSession(c *gin.Context) *SessionData {
	ret := &SessionData{}

	session := ginSessions.Default(c)
	sessionDataStr := session.Get("data")
	if nil == sessionDataStr {
		return ret
	}

	err := gulu.JSON.UnmarshalJSON([]byte(sessionDataStr.(string)), ret)
	if err != nil {
		return ret
	}

	c.Set("session", ret)
	return ret
}

func GetWorkspaceSession(session *SessionData) (ret *WorkspaceSession) {
	ret = &WorkspaceSession{}
	if nil == session.Workspaces {
		session.Workspaces = map[string]*WorkspaceSession{}
	}
	ret = session.Workspaces[WorkspaceDir]
	if nil == ret {
		ret = &WorkspaceSession{}
		session.Workspaces[WorkspaceDir] = ret
	}
	return
}

func RemoveWorkspaceSession(session *SessionData) {
	delete(session.Workspaces, WorkspaceDir)
}

// IsBrowserRequest 判断请求是否来自浏览器（非 ZNotes 原生客户端）。
// 原生客户端（桌面 Electron、Android/iOS/Harmony）的 User-Agent 均以 "ZNotes/" 开头，
// 其余视为浏览器。该口径与前端 getFrontend()、electron/main.js 设置的 UA 前缀、
// 以及 session 鉴权中既有的 HasPrefix(ua, "ZNotes/") 判断保持一致。
func IsBrowserRequest(c *gin.Context) bool {
	return !strings.HasPrefix(c.GetHeader("User-Agent"), "ZNotes/")
}
