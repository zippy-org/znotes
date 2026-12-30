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

package mcp

import (
	"encoding/json"
	"io"
	"net/http"

	"github.com/gin-gonic/gin"
	"znotes/kernel/mcp/tools"
	"znotes/kernel/model"
)

func Serve(ginServer *gin.Engine) {
	tools.APIHandler = ginServer

	// OAuth 2.1 授权服务器与元数据，供 Claude 等客户端以连接器方式接入
	ginServer.GET("/.well-known/oauth-authorization-server", model.OAuthAuthorizationServerMetadata)
	ginServer.GET("/.well-known/oauth-authorization-server/*path", model.OAuthAuthorizationServerMetadata)
	ginServer.GET("/.well-known/oauth-protected-resource", model.OAuthProtectedResourceMetadata)
	ginServer.GET("/.well-known/oauth-protected-resource/*path", model.OAuthProtectedResourceMetadata)
	ginServer.POST("/oauth/register", model.OAuthRegister)
	ginServer.GET("/oauth/authorize", model.OAuthAuthorize)
	ginServer.POST("/oauth/authorize", model.OAuthAuthorizeDecision)
	ginServer.POST("/oauth/token", model.OAuthToken)
	ginServer.POST("/oauth/revoke", model.OAuthRevoke)

	// MCP 工具暴露任意工作区文件读写删、SQL、插件分发等管理级原语，必须要求管理员角色，
	// 否则 Publish 匿名模式注入的 RoleReader JWT 可经此链路越权调用全部工具。
	ginServer.POST("/mcp", challengeAuth, model.CheckAuth, model.CheckAdminRole, model.CheckReadonly, handlePost)
	ginServer.GET("/mcp", challengeAuth, model.CheckAuth, model.CheckAdminRole, func(c *gin.Context) {
		c.Status(http.StatusMethodNotAllowed)
	})
	ginServer.DELETE("/mcp", challengeAuth, model.CheckAuth, model.CheckAdminRole, model.CheckReadonly, handleDelete)
}

// challengeAuth 在未认证时返回带 WWW-Authenticate 的 401，客户端据此发现 OAuth 授权服务器并发起授权流程。
func challengeAuth(c *gin.Context) {
	if model.IsMCPRequestAuthorized(c) {
		c.Next()
		return
	}
	header := `Bearer resource_metadata="` + model.OAuthBaseURL(c) + `/.well-known/oauth-protected-resource", scope="` + model.OAuthScope + `"`
	if "" != c.GetHeader("Authorization") {
		header += `, error="invalid_token"`
	}
	c.Header("WWW-Authenticate", header)
	c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
}

func handlePost(c *gin.Context) {
	body, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.JSON(http.StatusOK, JsonRpcErrorResponse{
			JsonRpc: "2.0",
			Error:   RpcError{Code: -32700, Message: "Parse error"},
			ID:      nil,
		})
		return
	}

	var req JsonRpcRequest
	if err := json.Unmarshal(body, &req); err != nil {
		c.JSON(http.StatusOK, JsonRpcErrorResponse{
			JsonRpc: "2.0",
			Error:   RpcError{Code: -32700, Message: "Parse error"},
			ID:      nil,
		})
		return
	}

	if req.JsonRpc != "2.0" {
		c.JSON(http.StatusOK, JsonRpcErrorResponse{
			JsonRpc: "2.0",
			Error:   RpcError{Code: -32600, Message: "Invalid Request"},
			ID:      req.ID,
		})
		return
	}

	if req.Method == "" {
		c.JSON(http.StatusOK, JsonRpcErrorResponse{
			JsonRpc: "2.0",
			Error:   RpcError{Code: -32600, Message: "Invalid Request"},
			ID:      req.ID,
		})
		return
	}

	protoVersion := c.GetHeader("MCP-Protocol-Version")
	if protoVersion == ProtocolV20260728 {
		handlePost2026(c, &req)
		return
	}

	var session *Session
	if req.Method == "initialize" {
		session = newSession()
	} else {
		sessionID := c.GetHeader("Mcp-Session-Id")
		if sessionID == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Mcp-Session-Id required"})
			return
		}
		session = getSession(sessionID)
		if session == nil {
			c.JSON(http.StatusNotFound, gin.H{"error": "session not found"})
			return
		}
	}

	response := processRequest(&req, session, protoVersion)

	if req.Method == "initialize" {
		c.Header("Mcp-Session-Id", session.ID)
	}

	writeResponse(c, response)
}

func handlePost2026(c *gin.Context, req *JsonRpcRequest) {
	mcpMethod := c.GetHeader("Mcp-Method")
	if mcpMethod != "" && mcpMethod != req.Method {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Mcp-Method header does not match body method"})
		return
	}

	response := processRequest2026(req)
	writeResponse(c, response)
}

func writeResponse(c *gin.Context, response any) {
	switch v := response.(type) {
	case nil:
		c.Status(http.StatusAccepted)
	case *JsonRpcResponse:
		c.JSON(http.StatusOK, v)
	case *JsonRpcErrorResponse:
		c.JSON(http.StatusOK, v)
	}
}

func handleDelete(c *gin.Context) {
	sessionID := c.GetHeader("Mcp-Session-Id")
	if sessionID == "" {
		c.Status(http.StatusBadRequest)
		return
	}
	removeSession(sessionID)
	c.Status(http.StatusOK)
}
