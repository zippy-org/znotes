# ZNotes

*Your knowledge, organized.*

ZNotes est une application de prise de notes par blocs, locale d'abord, avec des bases de données (vues tableau, galerie, kanban, calendrier), des références entre blocs, une recherche plein texte et des cartes de révision. Elle tourne en application de bureau (Electron), en serveur web (Docker) et sur Android.

## Structure

| Dossier | Contenu |
|---|---|
| `kernel/` | Noyau Go : serveur HTTP, moteur de données, API, index SQLite |
| `kernel/lib/` | Bibliothèques Go maintenues avec ZNotes (synchronisation, journalisation, SQLite, etc.) |
| `app/` | Interface TypeScript (bureau, web, mobile), compilée par webpack dans `app/stage/build/` |
| `app/appearance/` | Thèmes, icônes et traductions |
| `docs/` | API HTTP, connecteur MCP / Claude, format `.sy` et organisation de l'espace de travail |
| `scripts/` | Scripts de packaging bureau et génération de la référence API |

## API et connecteur Claude

- [docs/API.md](docs/API.md) : guide de l'API HTTP avec exemples
- [docs/API-REFERENCE.md](docs/API-REFERENCE.md) : référence complète de tous les endpoints, générée par `python3 scripts/gen-api-reference.py` (également servie en OpenAPI 3.1 sur `/stage/openapi.json`)
- [docs/MCP.fr.md](docs/MCP.fr.md) : serveur MCP intégré (`/mcp`) et ajout de ZNotes comme connecteur dans Claude

## Développement

```bash
cd app && pnpm install && pnpm run dev
```

```bash
cd kernel && go build -tags "fts5 sqlcipher" -o ../app/kernel-darwin-arm64/ZNotes-Kernel .
```

## Serveur

L'image Docker se construit depuis la racine avec le `Dockerfile`. Le dossier `deploy-vps` voisin contient la configuration Docker Compose de production.

## Licence

ZNotes est un logiciel libre distribué sous licence GNU AGPL-3.0 (voir `LICENSE`). Les mentions de droits d'auteur des travaux dont il est dérivé figurent dans `NOTICE`.
