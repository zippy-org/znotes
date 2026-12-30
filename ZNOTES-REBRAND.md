# ZNotes rebrand

Every product label, technical identifier and file name now uses ZNotes. This includes the kernel module (`znotes/kernel`), the libraries vendored under `kernel/lib/`, the global frontend object `window.znotes`, the plugin module `znotes`, the `znotes://` scheme, the `ZNOTES_*` environment variables, `~/.config/znotes`, the `.znotes` metadata folders, the SQLite FTS tokenizer `znotes` and the Android/Electron identifier `app.znotes`.

## Existing installs

- On boot the kernel renames a notebook's hidden metadata folder to `.znotes` when that folder is the only hidden one holding metadata files (`model/metadir.go`). Documents are not touched.
- The desktop app reads `~/.config/znotes/workspace.json` and stores browser data in `ZNotes-Electron`. Earlier configuration folders are not read.
- The index databases (`temp/znotes.db`, …) are rebuilt on first boot; index and log files left in `temp/` under other names can be deleted afterwards.
- Notebook encryption keys are derived with ZNotes labels. Decrypt any encrypted notebook with the previous build before upgrading.
- The Android application ID is `app.znotes`, so the app installs alongside any earlier build instead of updating it.
- Plugins written against the previous global object and module name must be updated to `window.znotes` and `require("znotes")`.

## Removed

The bundled user guide, the upstream changelogs, the upstream CI, the official cloud account, subscription and sync service, the update checker, the inbox, the subscription button, the WeChat reminder, sharing to and links to the community forum, and the previous logo (replaced everywhere by the ZNotes Z, generated from one geometry). S3, WebDAV and local-folder sync are available without an account.

## Server

The production host is `znotes.snapvid.ai` (Traefik router `znotes`, container `znotes`, path `/opt/znotes`). Its DNS record must exist before clients built with this host are installed.
