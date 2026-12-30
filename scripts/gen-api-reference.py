#!/usr/bin/env python3
"""Generate the complete ZNotes HTTP API reference from the kernel sources.

Outputs:
  docs/API-REFERENCE.md   human-readable reference of every endpoint
  app/stage/openapi.json  OpenAPI 3.1 description used by tools and by the MCP `api` tool

Run from the repository root after adding or changing an endpoint:
  python3 scripts/gen-api-reference.py
"""

import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_DIR = os.path.join(ROOT, "kernel", "api")
ROUTER = os.path.join(API_DIR, "router.go")
CURATED_DOC = os.path.join(ROOT, "docs", "API.md")
OUT_MD = os.path.join(ROOT, "docs", "API-REFERENCE.md")
OUT_OPENAPI = os.path.join(ROOT, "app", "stage", "openapi.json")

ROUTE_RE = re.compile(r'ginServer\.(?:Handle\("(GET|POST|PUT|DELETE|PATCH)",|Any\()\s*"(/api/[^"*]+)",\s*(.*?)\)\s*(?://\s*(.*))?$')
FUNC_RE = re.compile(r'^func (\w+)\(c \*gin\.Context\) \{', re.M)
ARG_RE = re.compile(r'arg\["([A-Za-z0-9_]+)"\](?:\.\(([^)]+)\))?')
BIND_RE = re.compile(r'BindJsonArg(?:\[[^\]]+\])?\("([A-Za-z0-9_]+)",\s*&(\w+),\s*(true|false)')
VAR_RE = re.compile(r'\bvar\s+([\w, ]+?)\s+([\w\[\]\.\*]+)\s*$', re.M)
SHORT_VAR_RE = re.compile(r'\b(\w+)\s*:?=\s*(""|false|true|0|\[\]string\{\}|map\[string\]any\{\})')

GO_TO_JSON = {
    "string": "string",
    "bool": "boolean",
    "float64": "number",
    "int": "integer",
    "int64": "integer",
    "[]any": "array",
    "[]interface{}": "array",
    "[]string": "array",
    "map[string]any": "object",
    "map[string]interface{}": "object",
}

GROUP_TITLES = {
    "account": "Account", "ai": "AI", "archive": "Archive", "asset": "Assets", "attr": "Attributes",
    "av": "Attribute views (databases)", "bazaar": "Marketplace", "block": "Blocks", "bookmark": "Bookmarks",
    "broadcast": "Broadcast", "clipboard": "Clipboard", "cloud": "Cloud", "export": "Export", "file": "Files",
    "filetree": "Documents (file tree)", "format": "Formatting", "graph": "Graph", "history": "History",
    "icon": "Icons", "import": "Import", "inbox": "Inbox", "lute": "Markdown engine", "network": "Network",
    "notebook": "Notebooks", "notification": "Notifications", "outline": "Outline", "petal": "Plugins (petals)",
    "plugin": "Plugins", "query": "Query", "ref": "References", "repo": "Data repository (snapshots)",
    "riff": "Flashcards", "search": "Search", "setting": "Settings", "snippet": "Snippets", "sql": "SQL",
    "storage": "Local storage", "sync": "Sync", "system": "System", "tag": "Tags", "template": "Templates",
    "transactions": "Transactions", "ui": "UI", "workspace": "Workspace", "convert": "Conversion",
    "dailynote": "Daily notes", "mcp": "MCP", "agent": "Agent",
}


def load_handlers():
    """Map handler name -> (body, leading comment, source file)."""
    handlers = {}
    for name in sorted(os.listdir(API_DIR)):
        if not name.endswith(".go") or name.endswith("_test.go"):
            continue
        src = open(os.path.join(API_DIR, name), encoding="utf-8").read()
        for m in FUNC_RE.finditer(src):
            start = m.end()
            depth, i = 1, start
            while depth and i < len(src):
                if src[i] == "{":
                    depth += 1
                elif src[i] == "}":
                    depth -= 1
                i += 1
            body = src[start:i - 1]
            comment_lines = []
            j = src.rfind("\n", 0, m.start() - 1)
            while j > 0:
                prev = src.rfind("\n", 0, j)
                line = src[prev + 1:j].strip()
                if not line.startswith("//"):
                    break
                comment_lines.insert(0, line.lstrip("/ ").strip())
                j = prev
            handlers[m.group(1)] = (body, " ".join(comment_lines), name)
    return handlers


def var_types(body):
    types = {}
    for m in VAR_RE.finditer(body):
        for v in m.group(1).split(","):
            types[v.strip()] = m.group(2)
    for m in SHORT_VAR_RE.finditer(body):
        literal = m.group(2)
        types.setdefault(m.group(1), {"\"\"": "string", "false": "bool", "true": "bool", "0": "int",
                                      "[]string{}": "[]string", "map[string]any{}": "map[string]any"}[literal])
    return types


def extract_params(body):
    params = {}
    types = var_types(body)
    for m in BIND_RE.finditer(body):
        key, var, required = m.group(1), m.group(2), m.group(3) == "true"
        go_type = types.get(var, "")
        params[key] = {"type": GO_TO_JSON.get(go_type, "string" if not go_type else "object"), "required": required}
    for m in ARG_RE.finditer(body):
        key, go_type = m.group(1), (m.group(2) or "").strip()
        p = params.setdefault(key, {"type": GO_TO_JSON.get(go_type, ""), "required": False})
        if not p["type"] and go_type:
            p["type"] = GO_TO_JSON.get(go_type, "")
    # 未做存在性检查就直接类型断言的参数视为必填
    for key, p in params.items():
        k = re.escape(key)
        asserted = re.search(r'(?<!, )(?<!ok := )arg\["%s"\]\.\(' % k, body) is not None
        checked = re.search(r'(nil\s*[!=]=\s*arg\["%s"\]|arg\["%s"\]\s*[!=]=\s*nil|, ok :?= arg\["%s"\]|arg\["%s"\]\.\([^)]*\); ok|, ok :?= arg\["%s"\]\.\()' % (k, k, k, k, k), body) is not None
        if not p["required"] and asserted and not checked:
            p["required"] = True
        if not p["type"]:
            p["type"] = "any"
    return params


def auth_level(middlewares):
    if "model.CheckAuth" not in middlewares:
        return "public"
    if "model.CheckAdminRole" in middlewares:
        return "admin"
    if "model.CheckEditRole" in middlewares:
        return "editor"
    return "reader"


def humanize(path):
    name = path.rstrip("/").split("/")[-1]
    words = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", name).replace("_", " ").split()
    text = " ".join(words).lower()
    return text[:1].upper() + text[1:]


def main():
    handlers = load_handlers()
    curated = set(re.findall(r"/api/[A-Za-z0-9/_]+", open(CURATED_DOC, encoding="utf-8").read()))
    routes = []
    seen = set()
    for line in open(ROUTER, encoding="utf-8"):
        m = ROUTE_RE.search(line.strip())
        if not m:
            continue
        method, path, rest, note = m.groups()
        method = method or "POST"
        parts = [p.strip() for p in rest.split(",")]
        handler = parts[-1]
        middlewares = parts[:-1]
        if (method, path) in seen:
            continue
        seen.add((method, path))
        body, comment, src = handlers.get(handler, ("", "", ""))
        multipart = "MultipartForm" in body or "FormFile" in body
        params = {} if multipart else extract_params(body)
        whole_body = not multipart and re.search(r"JSON\.MarshalJSON\(arg\)|MarshalJSON\(arg\)", body) is not None
        deprecated = handler == "deprecated" or bool(note and "TODO" in note)
        group = path.split("/")[2]
        routes.append({
            "method": method, "path": path, "handler": handler, "group": group,
            "auth": auth_level(middlewares), "readonlyBlocked": "model.CheckReadonly" in middlewares,
            "params": params, "multipart": multipart, "wholeBody": whole_body, "deprecated": deprecated,
            "note": (note or "").replace("TODO", "").strip(), "summary": humanize(path), "comment": comment,
            "source": src, "curated": path in curated,
        })

    routes.sort(key=lambda r: (r["group"], r["path"], r["method"]))
    groups = {}
    for r in routes:
        groups.setdefault(r["group"], []).append(r)

    # Markdown
    md = ["# ZNotes API reference", "",
          "This file is generated by `scripts/gen-api-reference.py` from `kernel/api`. Do not edit it by hand: change the handler, then run the script again.", "",
          "The narrative guide with request and response examples for the most common endpoints is [API.md](API.md). The machine-readable description is served by the kernel at `/stage/openapi.json` and is used by the MCP `api` tool (see [MCP.md](MCP.md)).", "",
          "## Conventions", "",
          "- Every endpoint is called with `POST` (unless stated otherwise) and a JSON body, even when it takes no parameter (send `{}`).",
          "- Authenticate with `Authorization: Token <API token>` (Settings → Authentication → API token), with an OAuth access token (`Authorization: Bearer <token>`, see [MCP.md](MCP.md)), or with the browser session.",
          "- Responses use the envelope `{\"code\": 0, \"msg\": \"\", \"data\": ...}`; a non-zero `code` is an error described by `msg`.",
          "- Access levels: `public` (no authentication), `reader`, `editor`, `admin`. Endpoints marked *write* are refused when the server runs in read-only mode.",
          "- Parameter types and required flags are inferred from the handler source; `any` means the handler accepts several shapes.", "",
          f"{len(routes)} endpoints in {len(groups)} groups.", "",
          "## Groups", ""]
    for g in sorted(groups):
        title = GROUP_TITLES.get(g, g.capitalize())
        anchor = re.sub(r"[^a-z0-9 -]", "", title.lower()).replace(" ", "-")
        md.append(f"- [{title}](#{anchor}) — {len(groups[g])}")
    md.append("")
    for g in sorted(groups):
        md += [f"## {GROUP_TITLES.get(g, g.capitalize())}", ""]
        for r in groups[g]:
            flags = [f"`{r['auth']}`"]
            if r["readonlyBlocked"]:
                flags.append("*write*")
            if r["curated"]:
                flags.append("examples in [API.md](API.md)")
            if r["deprecated"]:
                flags.append("**deprecated**")
            md.append(f"### `{r['method']} {r['path']}`")
            md.append("")
            md.append(f"{r['summary']}. Access: {', '.join(flags)}.")
            if r["comment"]:
                md += ["", f"> {r['comment']}"]
            if r["note"]:
                md += ["", f"> {r['note']}"]
            md.append("")
            if r["multipart"]:
                md += ["Body: `multipart/form-data` (file upload).", ""]
            elif r["wholeBody"]:
                md += ["Body: the whole JSON object is the configuration to save (same shape as returned by the matching getter).", ""]
            elif r["params"]:
                md += ["| Parameter | Type | Required |", "|---|---|---|"]
                for k, p in r["params"].items():
                    md.append(f"| `{k}` | {p['type']} | {'yes' if p['required'] else 'no'} |")
                md.append("")
            else:
                md += ["No parameters.", ""]
    open(OUT_MD, "w", encoding="utf-8").write("\n".join(md).rstrip() + "\n")

    # OpenAPI
    paths = {}
    for r in routes:
        op = {
            "operationId": r["path"][len("/api/"):].replace("/", "_"),
            "summary": r["summary"],
            "tags": [GROUP_TITLES.get(r["group"], r["group"].capitalize())],
            "x-znotes-access": r["auth"],
            "x-znotes-write": r["readonlyBlocked"],
            "deprecated": r["deprecated"],
            "responses": {"200": {"description": "Envelope {code, msg, data}",
                                  "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Envelope"}}}}},
        }
        if r["comment"]:
            op["description"] = r["comment"]
        if r["auth"] == "public":
            op["security"] = []
        if r["multipart"]:
            op["requestBody"] = {"content": {"multipart/form-data": {"schema": {"type": "object"}}}}
        elif r["method"] != "GET":
            props, required = {}, []
            for k, p in r["params"].items():
                props[k] = {} if p["type"] == "any" else {"type": p["type"]}
                if p["required"]:
                    required.append(k)
            schema = {"type": "object", "properties": props}
            if required:
                schema["required"] = required
            op["requestBody"] = {"content": {"application/json": {"schema": schema}}}
        paths.setdefault(r["path"], {})[r["method"].lower()] = op
    openapi = {
        "openapi": "3.1.0",
        "info": {"title": "ZNotes API", "version": json.load(open(os.path.join(ROOT, "app", "package.json")))["version"],
                 "description": "Complete ZNotes kernel HTTP API, generated from the sources. See docs/API.md for examples."},
        "servers": [{"url": "/"}],
        "security": [{"apiToken": []}, {"oauth": []}],
        "components": {
            "securitySchemes": {
                "apiToken": {"type": "apiKey", "in": "header", "name": "Authorization",
                             "description": "Token <API token> (Settings → Authentication)"},
                "oauth": {"type": "oauth2", "flows": {"authorizationCode": {
                    "authorizationUrl": "/oauth/authorize", "tokenUrl": "/oauth/token", "scopes": {"znotes": "Full access"}}}},
            },
            "schemas": {"Envelope": {"type": "object", "properties": {
                "code": {"type": "integer"}, "msg": {"type": "string"}, "data": {}}}},
        },
        "paths": paths,
    }
    json.dump(openapi, open(OUT_OPENAPI, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(routes)} endpoints, {len(groups)} groups -> {os.path.relpath(OUT_MD, ROOT)}, {os.path.relpath(OUT_OPENAPI, ROOT)}")


if __name__ == "__main__":
    sys.exit(main())
