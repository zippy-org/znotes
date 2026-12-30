**English** | [Français](MCP.fr.md)

# MCP server and Claude connector

ZNotes ships a [Model Context Protocol](https://modelcontextprotocol.io) server inside the kernel. Any MCP client — Claude (web, desktop, mobile), Claude Code, or another assistant — can read, write and manage the whole workspace through it.

- Endpoint: `https://<your-host>/mcp` (Streamable HTTP, JSON responses, protocol versions `2024-11-05`, `2025-06-18` and `2026-07-28`)
- Authentication: OAuth 2.1 (recommended, required by Claude connectors) or the API token
- Coverage: dedicated tools for everyday work plus the `api` tool, which reaches every HTTP endpoint listed in [API-REFERENCE.md](API-REFERENCE.md)

## Add ZNotes to Claude

1. In ZNotes, open <kbd>Settings → Authentication → MCP connector (Claude)</kbd> and copy the address (for the hosted server: `https://znotes.snapvid.ai/mcp`).
2. In Claude, open <kbd>Settings → Connectors → Add custom connector</kbd>, give it a name (for example `ZNotes`) and paste the address. Leave the OAuth client fields empty: Claude registers itself automatically.
3. Click <kbd>Connect</kbd>. A ZNotes page opens: sign in with the lock screen password or a passkey, then click <kbd>Allow</kbd> on the authorization screen.
4. Back in Claude, enable the connector in a conversation (tools menu) and ask, for example, "List my ZNotes notebooks" or "Create a document summarising this conversation in my Projects notebook".

The authorization stays valid as long as the connector is used at least once every 90 days. Revoke it at any time in <kbd>Settings → Authentication → Connected apps</kbd>.

### Claude Code

```bash
claude mcp add --transport http znotes https://znotes.snapvid.ai/mcp
```

Run `/mcp` inside Claude Code to complete the OAuth sign-in in the browser. To skip OAuth (for scripts or CI), pass the API token instead:

```bash
claude mcp add --transport http znotes https://znotes.snapvid.ai/mcp --header "Authorization: Token <API token>"
```

### Other clients

Any client that supports remote MCP servers with OAuth discovery works with the same address. Clients that only accept static headers can use `Authorization: Token <API token>` (<kbd>Settings → Authentication → API token</kbd>).

## Tools

| Tool | What it does |
|---|---|
| `notebook` | List, create, open, close, rename and remove notebooks; set their icon |
| `document` | Read, create, list, rename, move, duplicate, delete documents; search documents by title |
| `block` | Read blocks (Markdown, kramdown, children, DOM) and edit them (insert, prepend, append, update, move, delete, fold) |
| `search` | Full-text and semantic search across the workspace |
| `sql` | Read-only `SELECT` queries on the index (`blocks`, `attributes`, `refs`, …) |
| `attr` | Read and set block attributes |
| `ref` | Backlinks, mentions and reference refresh |
| `tag` | List, rename and remove tags |
| `outline` | Headings outline of a document |
| `dailynote` | Create or open today's daily note, append or prepend to it |
| `database` | Attribute views (databases): search, render views, manage columns, rows and values |
| `bookmark` | List, rename and remove bookmarks |
| `template` | Search, read, render, create and remove templates |
| `asset` | Find unused assets, clean them, inspect an asset; upload files already on the server |
| `file` | Read workspace files such as logs (for diagnostics) |
| `export` | Export a document as Markdown, HTML, DOCX, `.sy` archive, or the whole workspace as a backup |
| `import` | Import Markdown, `.sy` archives or a full backup from files on the server |
| `history` | Browse, search, read and roll back document history |
| `repo` | Data snapshots: list, create, tag, diff, search, check out |
| `sync` | Trigger synchronisation and read its status |
| `workspace` | Workspace list and information |
| `system` | Version, current time and workspace details |
| `unzip` | Extract an archive inside the workspace |
| `api` | Every other endpoint: `search(query)`, `describe(path)`, `call(path, body)` |

Each tool takes an `action` argument; the tool description lists the actions and their parameters. Tools that only make sense inside the ZNotes app (asking the user questions, opening panels, task lists, agent skills) and tools that would make the server fetch arbitrary URLs are not exposed to external clients.

### Reaching any feature with `api`

The `api` tool is generated from [openapi.json](../app/stage/openapi.json), so it always matches the running server:

```text
api(action="search", query="flashcard")          → POST /api/riff/addRiffCards — Add riff cards …
api(action="describe", path="/api/riff/getRiffDueCards")
api(action="call", path="/api/riff/getRiffDueCards", body={"deckID": "…"})
```

Responses are the usual envelope `{"code": 0, "msg": "", "data": …}`; a non-zero `code` is reported to the client as a tool error. File uploads (`multipart/form-data`) are not available through MCP.

## Security

- Every MCP call runs with administrator rights on the workspace. Only authorize clients you trust, and review the list in <kbd>Connected apps</kbd> from time to time.
- The OAuth flow requires the lock screen password or a passkey, then an explicit <kbd>Allow</kbd>. Authorization codes are single-use, valid 5 minutes and bound to a PKCE `S256` challenge.
- Access tokens last one hour and are kept in memory only (a restart simply makes clients refresh). Refresh tokens rotate on every use, last 90 days and are stored hashed in `conf/oauth.json`.
- Redirect URIs must use HTTPS or a loopback address. Unused client registrations are pruned after a day.
- When the server runs in read-only mode, `/mcp` is refused.

## Endpoints (for client developers)

| Purpose | Endpoint |
|---|---|
| MCP | `POST /mcp` (also `DELETE /mcp` to end a session) |
| Protected resource metadata (RFC 9728) | `GET /.well-known/oauth-protected-resource` |
| Authorization server metadata (RFC 8414) | `GET /.well-known/oauth-authorization-server` |
| Dynamic client registration (RFC 7591) | `POST /oauth/register` |
| Authorization | `GET /oauth/authorize` (code flow, PKCE `S256` required) |
| Token | `POST /oauth/token` (`authorization_code`, `refresh_token`) |
| Revocation (RFC 7009) | `POST /oauth/revoke` |

An unauthenticated request to `/mcp` returns `401` with `WWW-Authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource"`, which is how clients discover the authorization server. OAuth access tokens are also accepted by the REST API (`Authorization: Bearer <token>`).

## Keeping the reference up to date

After adding or changing an endpoint in `kernel/api`, regenerate the reference and the OpenAPI description used by the `api` tool:

```bash
python3 scripts/gen-api-reference.py
```
