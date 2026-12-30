[English](MCP.md) | **Français**

# Serveur MCP et connecteur Claude

ZNotes intègre un serveur [Model Context Protocol](https://modelcontextprotocol.io) dans son noyau. N'importe quel client MCP (Claude sur le web, le bureau ou mobile, Claude Code, ou un autre assistant) peut lire, écrire et administrer tout l'espace de travail à travers lui.

- Adresse : `https://<votre-hôte>/mcp` (Streamable HTTP, réponses JSON, versions de protocole `2024-11-05`, `2025-06-18` et `2026-07-28`)
- Authentification : OAuth 2.1 (recommandé, obligatoire pour les connecteurs Claude) ou jeton API
- Couverture : des outils dédiés pour le travail courant, plus l'outil `api` qui atteint chaque endpoint HTTP listé dans [API-REFERENCE.md](API-REFERENCE.md)

## Ajouter ZNotes à Claude

1. Dans ZNotes, ouvrez <kbd>Paramètres → Authentification → Connecteur MCP (Claude)</kbd> et copiez l'adresse (pour le serveur hébergé : `https://znotes.snapvid.ai/mcp`).
2. Dans Claude, ouvrez <kbd>Paramètres → Connecteurs → Ajouter un connecteur personnalisé</kbd>, donnez-lui un nom (par exemple `ZNotes`) et collez l'adresse. Laissez vides les champs du client OAuth : Claude s'enregistre automatiquement.
3. Cliquez sur <kbd>Se connecter</kbd>. Une page ZNotes s'ouvre : connectez-vous avec le mot de passe de verrouillage ou une passkey, puis cliquez sur <kbd>Autoriser</kbd> sur l'écran d'autorisation.
4. De retour dans Claude, activez le connecteur dans une conversation (menu des outils) et demandez par exemple « Liste mes carnets ZNotes » ou « Crée un document qui résume cette conversation dans mon carnet Projets ».

L'autorisation reste valable tant que le connecteur sert au moins une fois tous les 90 jours. Vous pouvez la révoquer à tout moment dans <kbd>Paramètres → Authentification → Applications connectées</kbd>.

### Claude Code

```bash
claude mcp add --transport http znotes https://znotes.snapvid.ai/mcp
```

Lancez ensuite `/mcp` dans Claude Code pour terminer la connexion OAuth dans le navigateur. Pour se passer d'OAuth (scripts, CI), utilisez plutôt le jeton API :

```bash
claude mcp add --transport http znotes https://znotes.snapvid.ai/mcp --header "Authorization: Token <jeton API>"
```

### Autres clients

Tout client compatible avec les serveurs MCP distants et la découverte OAuth fonctionne avec la même adresse. Les clients qui n'acceptent que des en-têtes fixes peuvent utiliser `Authorization: Token <jeton API>` (<kbd>Paramètres → Authentification → Jeton API</kbd>).

## Outils

| Outil | Rôle |
|---|---|
| `notebook` | Lister, créer, ouvrir, fermer, renommer et supprimer des carnets ; changer leur icône |
| `document` | Lire, créer, lister, renommer, déplacer, dupliquer et supprimer des documents ; chercher un document par titre |
| `block` | Lire des blocs (Markdown, kramdown, enfants, DOM) et les modifier (insérer, ajouter avant ou après, mettre à jour, déplacer, supprimer, replier) |
| `search` | Recherche plein texte et sémantique dans tout l'espace |
| `sql` | Requêtes `SELECT` en lecture seule sur l'index (`blocks`, `attributes`, `refs`, …) |
| `attr` | Lire et écrire les attributs de blocs |
| `ref` | Rétroliens, mentions et rafraîchissement des références |
| `tag` | Lister, renommer et supprimer des étiquettes |
| `outline` | Plan des titres d'un document |
| `dailynote` | Créer ou ouvrir la note du jour, y ajouter du contenu au début ou à la fin |
| `database` | Vues d'attributs (bases de données) : recherche, rendu des vues, gestion des colonnes, lignes et valeurs |
| `bookmark` | Lister, renommer et supprimer des signets |
| `template` | Chercher, lire, rendre, créer et supprimer des modèles |
| `asset` | Trouver et nettoyer les ressources inutilisées, inspecter une ressource ; téléverser des fichiers déjà présents sur le serveur |
| `file` | Lire des fichiers de l'espace, comme les journaux (diagnostic) |
| `export` | Exporter un document en Markdown, HTML, DOCX ou archive `.sy`, ou tout l'espace en sauvegarde |
| `import` | Importer du Markdown, des archives `.sy` ou une sauvegarde complète depuis des fichiers du serveur |
| `history` | Parcourir, chercher, lire et restaurer l'historique des documents |
| `repo` | Instantanés de données : lister, créer, étiqueter, comparer, chercher, restaurer |
| `sync` | Lancer la synchronisation et consulter son état |
| `workspace` | Liste et informations des espaces de travail |
| `system` | Version, heure courante et détails de l'espace |
| `unzip` | Extraire une archive dans l'espace de travail |
| `api` | Tous les autres endpoints : `search(query)`, `describe(path)`, `call(path, body)` |

Chaque outil prend un argument `action` ; sa description liste les actions et leurs paramètres. Ne sont pas exposés aux clients externes : les outils qui n'ont de sens que dans l'application ZNotes (questions à l'utilisateur, ouverture de panneaux, listes de tâches, compétences de l'agent) et ceux qui feraient télécharger des URL arbitraires par le serveur.

### Atteindre n'importe quelle fonctionnalité avec `api`

L'outil `api` est généré à partir de [openapi.json](../app/stage/openapi.json) et correspond donc toujours au serveur en cours d'exécution :

```text
api(action="search", query="flashcard")          → POST /api/riff/addRiffCards — Add riff cards …
api(action="describe", path="/api/riff/getRiffDueCards")
api(action="call", path="/api/riff/getRiffDueCards", body={"deckID": "…"})
```

Les réponses suivent l'enveloppe habituelle `{"code": 0, "msg": "", "data": …}` ; un `code` non nul est remonté au client comme une erreur d'outil. Le téléversement de fichiers (`multipart/form-data`) n'est pas disponible via MCP.

## Sécurité

- Chaque appel MCP s'exécute avec les droits administrateur sur l'espace. N'autorisez que des clients de confiance et vérifiez régulièrement la liste dans <kbd>Applications connectées</kbd>.
- Le parcours OAuth exige le mot de passe de verrouillage ou une passkey, puis un clic explicite sur <kbd>Autoriser</kbd>. Les codes d'autorisation sont à usage unique, valables 5 minutes et liés à un défi PKCE `S256`.
- Les jetons d'accès durent une heure et ne sont gardés qu'en mémoire (après un redémarrage, les clients les rafraîchissent simplement). Les jetons de rafraîchissement changent à chaque usage, durent 90 jours et sont stockés hachés dans `conf/oauth.json`.
- Les URI de redirection doivent être en HTTPS ou sur une adresse de bouclage. Les enregistrements de clients jamais autorisés sont supprimés au bout d'un jour.
- Quand le serveur est en mode lecture seule, `/mcp` est refusé.

## Endpoints (pour les développeurs de clients)

| Rôle | Endpoint |
|---|---|
| MCP | `POST /mcp` (et `DELETE /mcp` pour fermer une session) |
| Métadonnées de ressource protégée (RFC 9728) | `GET /.well-known/oauth-protected-resource` |
| Métadonnées du serveur d'autorisation (RFC 8414) | `GET /.well-known/oauth-authorization-server` |
| Enregistrement dynamique de client (RFC 7591) | `POST /oauth/register` |
| Autorisation | `GET /oauth/authorize` (flux code, PKCE `S256` obligatoire) |
| Jeton | `POST /oauth/token` (`authorization_code`, `refresh_token`) |
| Révocation (RFC 7009) | `POST /oauth/revoke` |

Une requête non authentifiée sur `/mcp` renvoie `401` avec `WWW-Authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource"` : c'est ainsi que les clients découvrent le serveur d'autorisation. Les jetons d'accès OAuth sont aussi acceptés par l'API REST (`Authorization: Bearer <jeton>`).

## Garder la référence à jour

Après avoir ajouté ou modifié un endpoint dans `kernel/api`, régénérez la référence et la description OpenAPI utilisée par l'outil `api` :

```bash
python3 scripts/gen-api-reference.py
```
