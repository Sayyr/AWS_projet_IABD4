# Contrat des messages WebSocket

> **Source de vérité : [`shared/src/lib.rs`](../shared/src/lib.rs).** Les types TypeScript du front en sont générés
> (`cargo test -p shared`).

## Connexion

```
wss://<api-id>.execute-api.eu-north-1.amazonaws.com/<stage>?token=<idToken Cognito>
```

- `$connect` : la Lambda `connect` vérifie le JWT (signature JWKS du User Pool, émetteur, app client, `exp`, `token_use = id`).
  Jeton absent ou invalide : la connexion est refusée (HTTP 401), le front renvoie vers la page de connexion.
- La Lambda écrit `{ connectionId, userId, username, connectedAt, expiresAt }` dans la table **Connections** (TTL de 3 h).
  `roomId` est ajouté par `joinRoom`.
- `$disconnect` : suppression de la ligne. Les connexions mortes (réponse `410 Gone` à `postToConnection`) sont
  aussi supprimées pendant la diffusion.

Routage API Gateway : `routeSelectionExpression = $request.body.action`.

## Client → serveur

### `joinRoom`

```json
{ "action": "joinRoom", "roomId": "general" }
```

Rattache la connexion au salon (mise à jour de `roomId` dans Connections). Une connexion est dans **un seul salon** à
la fois. Le serveur répond par `roomHistory`, puis envoie `presence` à tous les membres du salon.

Le front renvoie `joinRoom` automatiquement après chaque reconnexion.

### `sendMessage`

```json
{
  "action": "sendMessage",
  "roomId": "general",
  "content": "Salut tout le monde",
  "clientMsgId": "6f1c2c1e-4c1b-4d0f-9b7e-0a3c2f5e8d11"
}
```

| Champ         | Règle                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| `roomId`      | Doit être le salon rejoint par la connexion, sinon erreur `NOT_IN_ROOM`.     |
| `content`     | Texte, 1000 caractères max, sinon erreur `BAD_REQUEST`. Peut être vide si `attachment`. |
| `clientMsgId` | UUID généré par le front, renvoyé tel quel pour réconcilier l'affichage optimiste. |
| `attachment`  | Optionnel : `{ "kind": "image", "url": "...", "name": "photo.jpg" }`. `url` doit être un `fileUrl` fourni par `getUploadUrl`, sinon erreur `BAD_REQUEST`. |

Le back enregistre le message dans **Messages** (PK `roomId`, SK `messageId`, un ULID donc trié par date) puis le diffuse avec `message`
à toutes les connexions du salon, **émetteur compris**.

### `typing`

```json
{ "action": "typing", "roomId": "general" }
```

Envoyé au plus toutes les 2 s pendant la frappe. Non persisté. Diffusé aux autres membres du salon.

### `getUploadUrl`

```json
{ "action": "getUploadUrl", "requestId": "…", "contentType": "image/jpeg", "contentLength": 184320 }
```

Formats acceptés : JPEG, PNG, WebP ; 2 Mo maximum. Le serveur répond `uploadUrl`, valable 5 min. Le front fait un `PUT`
sur `uploadUrl` avec ce type et cette taille exacts (signés, S3 refuse tout écart), puis envoie `sendMessage` avec
`attachment.url = fileUrl`.

## Serveur → client

Tous les messages serveur portent un champ `type`.

### `roomHistory`

```json
{
  "type": "roomHistory",
  "roomId": "general",
  "messages": [
    {
      "roomId": "general",
      "messageId": "01JEXAMPLE0000000000000000",
      "sentAt": "2026-12-09T20:14:03.512Z",
      "userId": "c4f8…-cognito-sub",
      "username": "karim",
      "content": "Hello !"
    }
  ]
}
```

Les **50 derniers** messages, **du plus ancien au plus récent** (Query `ScanIndexForward=false, Limit=50`, puis
inversion).

### `message`

```json
{
  "type": "message",
  "message": {
    "roomId": "general",
    "messageId": "01JEXAMPLE0000000000000001",
    "sentAt": "2026-12-09T20:15:41.020Z",
    "userId": "c4f8…-cognito-sub",
    "username": "demo",
    "content": "Salut tout le monde",
    "clientMsgId": "6f1c2c1e-4c1b-4d0f-9b7e-0a3c2f5e8d11"
  }
}
```

`sentAt` et `messageId` sont attribués par le back. `userId` / `username` viennent du JWT, jamais du client.

### `presence`

```json
{
  "type": "presence",
  "roomId": "general",
  "members": [
    { "userId": "c4f8…", "username": "demo" },
    { "userId": "9a21…", "username": "karim" }
  ]
}
```

Liste **complète** des membres connectés au salon (pas un diff), envoyée à tout le salon après chaque `joinRoom` et
chaque `$disconnect`. Obtenue par la GSI `roomId` de la table Connections, dédoublonnée par `userId`.

### `typing`

```json
{ "type": "typing", "roomId": "general", "userId": "9a21…", "username": "karim" }
```

Le front affiche l'indicateur pendant 3,5 s après le dernier événement.

### `uploadUrl`

```json
{ "type": "uploadUrl", "requestId": "…", "uploadUrl": "https://…presigned-put…", "fileUrl": "https://…" }
```

### `error`

```json
{ "type": "error", "code": "NOT_IN_ROOM", "message": "Rejoignez le salon avant d’écrire." }
```

Codes : `BAD_REQUEST`, `NOT_IN_ROOM`, `UNAUTHORIZED`, `INTERNAL`. Le front affiche `message` dans un bandeau.

## Salons

Liste fixe côté front et côté back : `general`, `projet-aws`, `entraide`, `random`.
