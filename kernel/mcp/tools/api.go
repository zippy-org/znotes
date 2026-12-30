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

package tools

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"

	"znotes/kernel/model"
	"znotes/kernel/util"
)

// APIHandler 是内核的 HTTP 处理器，由 mcp.Serve 注入，api 工具通过它在进程内调用任意 /api/ 接口。
var APIHandler http.Handler

const apiResponseLimit = 200 * 1024

var APITool = &Tool{
	Name:  "api",
	Title: "ZNotes HTTP API",
	Description: "Full access to every ZNotes HTTP endpoint (500+), for anything the dedicated tools do not cover " +
		"(attribute views/databases, flashcards, history, snapshots, settings, sync, export, bookmarks, graph, plugins…). " +
		"Actions: search(query) finds endpoints by keyword; describe(path) returns the parameters of one endpoint; " +
		"call(path, body) invokes it and returns the JSON envelope {code, msg, data} (code 0 = success). " +
		"Always describe an endpoint before calling it if you are unsure of its parameters. File uploads (multipart) are not supported here.",
	InputSchema: ToolSchema{
		Type: "object",
		Properties: map[string]Property{
			"action": {Type: "string", Description: "Operation", Enum: []string{"search", "describe", "call"}},
			"query":  {Type: "string", Description: "Keywords for search, e.g. \"flashcard\", \"attribute view\", \"snapshot\""},
			"path":   {Type: "string", Description: "Endpoint path, e.g. /api/notebook/lsNotebooks (for describe, call)"},
			"body":   {Type: "object", Description: "JSON body for call; use {} when the endpoint takes no parameter"},
			"method": {Type: "string", Description: "HTTP method for call (default POST)", Enum: []string{"POST", "GET"}},
		},
		Required: []string{"action"},
	},
	Handler: apiHandler,
}

func init() {
	register(APITool)
}

type apiOperation struct {
	Method  string
	Path    string
	Summary string
	Tag     string
	Access  string
	Write   bool
	Depr    bool
	Body    map[string]any
}

var (
	apiOpsOnce sync.Once
	apiOps     []*apiOperation
	apiOpsErr  error
)

func loadAPIOperations() ([]*apiOperation, error) {
	apiOpsOnce.Do(func() {
		data, err := os.ReadFile(filepath.Join(util.WorkingDir, "stage", "openapi.json"))
		if err != nil {
			apiOpsErr = fmt.Errorf("API description not found: %w", err)
			return
		}
		spec := struct {
			Paths map[string]map[string]struct {
				Summary     string         `json:"summary"`
				Tags        []string       `json:"tags"`
				Access      string         `json:"x-znotes-access"`
				Write       bool           `json:"x-znotes-write"`
				Deprecated  bool           `json:"deprecated"`
				RequestBody map[string]any `json:"requestBody"`
			} `json:"paths"`
		}{}
		if apiOpsErr = json.Unmarshal(data, &spec); apiOpsErr != nil {
			return
		}
		for path, methods := range spec.Paths {
			for method, op := range methods {
				tag := ""
				if 0 < len(op.Tags) {
					tag = op.Tags[0]
				}
				apiOps = append(apiOps, &apiOperation{Method: strings.ToUpper(method), Path: path, Summary: op.Summary, Tag: tag,
					Access: op.Access, Write: op.Write, Depr: op.Deprecated, Body: op.RequestBody})
			}
		}
		sort.Slice(apiOps, func(i, j int) bool { return apiOps[i].Path < apiOps[j].Path })
	})
	return apiOps, apiOpsErr
}

func apiText(text string, isError bool) (CallToolResult, error) {
	return CallToolResult{Content: []ContentItem{{Type: "text", Text: text}}, IsError: isError}, nil
}

func apiHandler(args map[string]any) (CallToolResult, error) {
	action, _ := args["action"].(string)
	switch action {
	case "search":
		return apiSearch(args)
	case "describe":
		return apiDescribe(args)
	case "call":
		return apiCall(args)
	}
	return apiText("unknown action '"+action+"', expected one of: [search, describe, call]", true)
}

func apiSearch(args map[string]any) (CallToolResult, error) {
	ops, err := loadAPIOperations()
	if err != nil {
		return apiText(err.Error(), true)
	}
	query, _ := args["query"].(string)
	terms := strings.Fields(strings.ToLower(query))
	var lines []string
	for _, op := range ops {
		haystack := strings.ToLower(op.Path + " " + op.Summary + " " + op.Tag)
		match := true
		for _, term := range terms {
			if !strings.Contains(haystack, term) {
				match = false
				break
			}
		}
		if !match || op.Depr {
			continue
		}
		lines = append(lines, fmt.Sprintf("%s %s — %s [%s, %s]", op.Method, op.Path, op.Summary, op.Tag, op.Access))
		if 80 <= len(lines) {
			lines = append(lines, "… more results, refine the query")
			break
		}
	}
	if 0 == len(lines) {
		return apiText("no endpoint matches '"+query+"'; try a shorter keyword (e.g. block, av, riff, repo, export)", false)
	}
	return apiText(strings.Join(lines, "\n"), false)
}

func apiDescribe(args map[string]any) (CallToolResult, error) {
	ops, err := loadAPIOperations()
	if err != nil {
		return apiText(err.Error(), true)
	}
	path, _ := args["path"].(string)
	var out []string
	for _, op := range ops {
		if op.Path != path {
			continue
		}
		body, _ := json.MarshalIndent(op.Body, "", "  ")
		flags := op.Access
		if op.Write {
			flags += ", write"
		}
		if op.Depr {
			flags += ", deprecated"
		}
		out = append(out, fmt.Sprintf("%s %s — %s (%s)\nrequestBody: %s", op.Method, op.Path, op.Summary, flags, body))
	}
	if 0 == len(out) {
		return apiText("unknown endpoint '"+path+"', use action=search first", true)
	}
	return apiText(strings.Join(out, "\n\n"), false)
}

func apiCall(args map[string]any) (CallToolResult, error) {
	if nil == APIHandler {
		return apiText("API dispatcher is not available", true)
	}
	path, _ := args["path"].(string)
	if !strings.HasPrefix(path, "/api/") || strings.Contains(path, "..") {
		return apiText("path must start with /api/", true)
	}
	method, _ := args["method"].(string)
	method = strings.ToUpper(method)
	if "" == method {
		method = http.MethodPost
	}
	if http.MethodPost != method && http.MethodGet != method {
		return apiText("method must be POST or GET", true)
	}

	body := args["body"]
	if nil == body {
		body = map[string]any{}
	}
	if s, ok := body.(string); ok {
		// 兼容把 JSON 作为字符串传入的客户端
		var parsed any
		if err := json.Unmarshal([]byte(s), &parsed); nil == err {
			body = parsed
		}
	}
	payload, err := json.Marshal(body)
	if err != nil {
		return apiText("invalid body: "+err.Error(), true)
	}

	var req *http.Request
	if http.MethodGet == method {
		req = httptest.NewRequest(method, path, nil)
	} else {
		req = httptest.NewRequest(method, path, bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
	}
	req.RemoteAddr = "127.0.0.1:0"
	req.Header.Set("Authorization", "Token "+model.InternalAPIToken())
	req.Header.Set("User-Agent", "ZNotes-MCP")
	recorder := httptest.NewRecorder()
	APIHandler.ServeHTTP(recorder, req)

	text := recorder.Body.String()
	if apiResponseLimit < len(text) {
		text = text[:apiResponseLimit] + fmt.Sprintf("\n… truncated (%d bytes total); narrow the request", recorder.Body.Len())
	}
	isError := http.StatusOK != recorder.Code
	if !isError {
		envelope := struct {
			Code *int `json:"code"`
		}{}
		if nil == json.Unmarshal(recorder.Body.Bytes(), &envelope) && nil != envelope.Code && 0 != *envelope.Code {
			isError = true
		}
	}
	if http.StatusOK != recorder.Code {
		text = fmt.Sprintf("HTTP %d\n%s", recorder.Code, text)
	}
	return apiText(text, isError)
}
