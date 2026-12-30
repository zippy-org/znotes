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
	"sort"

	"znotes/kernel/mcp/tools"
	"znotes/kernel/util"
)

var supportedProtocolVersions = map[string]bool{
	"2025-06-18": true,
	"2024-11-05": true,
	"2026-07-28": true,
}

func processRequest(req *JsonRpcRequest, session *Session, protocolVersion string) any {
	isNotification := req.ID == nil

	switch req.Method {
	case "initialize":
		if isNotification {
			return nil
		}
		return handleInitialize(req, session)

	case "notifications/initialized":
		session.ready = true
		return nil

	case "ping":
		if isNotification {
			return nil
		}
		return &JsonRpcResponse{
			JsonRpc: "2.0",
			Result:  map[string]any{},
			ID:      req.ID,
		}

	case "tools/list":
		if isNotification {
			return nil
		}
		return handleToolsList(req.ID)

	case "tools/call":
		if isNotification {
			return nil
		}
		return handleToolsCall(req)

	default:
		if isNotification {
			return nil
		}
		return &JsonRpcErrorResponse{
			JsonRpc: "2.0",
			Error:   RpcError{Code: -32601, Message: "Method not found"},
			ID:      req.ID,
		}
	}
}

func processRequest2026(req *JsonRpcRequest) any {
	isNotification := req.ID == nil

	switch req.Method {
	case "server/discover":
		if isNotification {
			return nil
		}
		return handleDiscover(req)

	case "ping":
		if isNotification {
			return nil
		}
		return &JsonRpcResponse{
			JsonRpc: "2.0",
			Result:  map[string]any{},
			ID:      req.ID,
		}

	case "tools/list":
		if isNotification {
			return nil
		}
		return handleToolsList2026(req.ID)

	case "tools/call":
		if isNotification {
			return nil
		}
		return handleToolsCall(req)

	default:
		if isNotification {
			return nil
		}
		return &JsonRpcErrorResponse{
			JsonRpc: "2.0",
			Error:   RpcError{Code: -32601, Message: "Method not found"},
			ID:      req.ID,
		}
	}
}

func handleInitialize(req *JsonRpcRequest, session *Session) *JsonRpcResponse {
	params, _ := req.Params.(map[string]any)

	serverVersion := ProtocolVersion
	if clientVersion, ok := params["protocolVersion"].(string); ok {
		if supportedProtocolVersions[clientVersion] {
			serverVersion = clientVersion
		}
	}

	session.initialized = true

	return &JsonRpcResponse{
		JsonRpc: "2.0",
		Result: map[string]any{
			"protocolVersion": serverVersion,
			"capabilities": ServerCapabilities{
				Tools: &ToolsCapability{ListChanged: false},
			},
			"serverInfo": ServerInfo{
				Name:    ServerName,
				Version: util.Ver,
			},
			"instructions": serverInstructions,
		},
		ID: req.ID,
	}
}

// internalOnlyTools 只服务于应用内 AI 助手（依赖应用界面或会话状态），不通过外部 MCP 端点暴露；
// 联网类工具也不暴露，避免外部客户端借服务器访问内网，客户端可使用自身的联网能力。
var internalOnlyTools = map[string]bool{
	"question":     true,
	"todo_write":   true,
	"frontend":     true,
	"skill":        true,
	"inbox":        true,
	"http_request": true,
	"web_fetch":    true,
	"web_search":   true,
}

func externalTools() []*tools.Tool {
	ret := []*tools.Tool{}
	for _, t := range tools.GetAllTools() {
		if !internalOnlyTools[t.Name] && ("" == t.Source || "native" == t.Source) {
			ret = append(ret, t)
		}
	}
	sort.Slice(ret, func(i, j int) bool { return ret[i].Name < ret[j].Name })
	return ret
}

const serverInstructions = `ZNotes is a block-based note-taking workspace (notebooks > documents > blocks, every block has an ID like 20240101120000-abc1234). ` +
	`Start with notebook(action=list) and document/search to locate content; read documents with document(action=get) or block tools; write Markdown with block or document tools. ` +
	`The sql tool queries the blocks table (SELECT … FROM blocks WHERE …) for precise lookups. ` +
	`Use the api tool for every other feature (databases/attribute views, flashcards, history, snapshots, settings, export, bookmarks, graph…): api(action=search) then api(action=describe) then api(action=call). ` +
	`Prefer reading before writing, and confirm with the user before deleting notebooks, documents or data.`

func handleToolsList(id any) *JsonRpcResponse {
	toolList := externalTools()
	return &JsonRpcResponse{
		JsonRpc: "2.0",
		Result:  map[string]any{"tools": toolList},
		ID:      id,
	}
}

func handleToolsCall(req *JsonRpcRequest) any {
	params, ok := req.Params.(map[string]any)
	if !ok {
		return &JsonRpcErrorResponse{
			JsonRpc: "2.0",
			Error:   RpcError{Code: -32602, Message: "Invalid params"},
			ID:      req.ID,
		}
	}

	toolName, _ := params["name"].(string)
	if toolName == "" {
		return &JsonRpcErrorResponse{
			JsonRpc: "2.0",
			Error:   RpcError{Code: -32602, Message: "Invalid params: name is required"},
			ID:      req.ID,
		}
	}

	t := tools.LookupTool(toolName)
	if t != nil && internalOnlyTools[t.Name] {
		t = nil
	}
	if t == nil {
		return &JsonRpcResponse{
			JsonRpc: "2.0",
			Result: tools.CallToolResult{
				Content: []tools.ContentItem{{Type: "text", Text: "tool not found: " + toolName}},
				IsError: true,
			},
			ID: req.ID,
		}
	}

	toolArgs, _ := params["arguments"].(map[string]any)
	if toolArgs == nil {
		toolArgs = map[string]any{}
	}

	result, err := t.Handler(toolArgs)
	if err != nil {
		return &JsonRpcResponse{
			JsonRpc: "2.0",
			Result: tools.CallToolResult{
				Content: []tools.ContentItem{{Type: "text", Text: err.Error()}},
				IsError: true,
			},
			ID: req.ID,
		}
	}

	return &JsonRpcResponse{
		JsonRpc: "2.0",
		Result:  result,
		ID:      req.ID,
	}
}

func handleDiscover(req *JsonRpcRequest) *JsonRpcResponse {
	return &JsonRpcResponse{
		JsonRpc: "2.0",
		Result: map[string]any{
			"protocolVersion": ProtocolV20260728,
			"capabilities": ServerCapabilities{
				Tools: &ToolsCapability{ListChanged: false},
			},
			"serverInfo": ServerInfo{
				Name:    ServerName,
				Version: util.Ver,
			},
			"instructions": serverInstructions,
		},
		ID: req.ID,
	}
}

func handleToolsList2026(id any) *JsonRpcResponse {
	toolList := externalTools()
	return &JsonRpcResponse{
		JsonRpc: "2.0",
		Result: map[string]any{
			"tools":      toolList,
			"ttlMs":      60000,
			"cacheScope": "user",
		},
		ID: id,
	}
}
