# Contrat des messages WebSocket

> **Statut : proposition, à valider à deux** (feature 1 de la todolist).
> Le front l'implémente déjà ([`frontend/src/types/contract.ts`](../frontend/src/types/contract.ts)) et le
> faux back du mode simulé s'y conforme. Toute modification doit être reportée aux deux endroits.

## Connexion

```
wss://<api-id>.execute-api.eu-north-1.amazonaws.com/<stage>?token=<idToken Cognito>
```

- `$connect` : la Lambda `connect` vérifie le JWT (signature JWKS du User Pool, `exp`, `token_use = id`).
  Jeton absent ou invalide : la connexion est refusée (HTTP 401), le front renvoie vers la page de connexion.
- La Lambda écrit `{ connectionId, userId, username, roomId: null, expiresAt }` dans la table **Connections**.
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
| `content`     | Texte, 1000 caractères max (tronqué côté back). Peut être vide si `attachment`. |
| `clientMsgId` | UUID généré par le front, renvoyé tel quel pour réconcilier l'affichage optimiste. |
| `attachment`  | Optionnel (bonus images) : `{ "kind": "image", "url": "...", "name": "photo.jpg" }` |

Le back enregistre le message dans **Messages** (PK `roomId`, SK `sentAt#messageId`) puis le diffuse avec `message`
à toutes les connexions du salon, **émetteur compris**.

### `typing` (bonus)

```json
{ "action": "typing", "roomId": "general" }
```

Envoyé au plus toutes les 2 s pendant la frappe. Non persisté. Diffusé aux autres membres du salon.

### `getUploadUrl` (bonus)

```json
{ "action": "getUploadUrl", "requestId": "…", "contentType": "image/jpeg", "fileName": "photo.jpg" }
```

Le serveur répond `uploadUrl`. Le front fait un `PUT` sur `uploadUrl`, puis envoie `sendMessage` avec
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

### `uploadUrl` (bonus)

```json
{ "type": "uploadUrl", "requestId": "…", "uploadUrl": "https://…presigned-put…", "fileUrl": "https://…" }
```

### `error`

```json
{ "type": "error", "code": "NOT_IN_ROOM", "message": "Rejoignez le salon avant d’écrire." }
```

Codes : `BAD_REQUEST`, `NOT_IN_ROOM`, `UNAUTHORIZED`, `INTERNAL`. Le front affiche `message` dans un bandeau.

## Salons

Liste fixe côté front et côté back (feature 6) : `general`, `projet-aws`, `entraide`, `random`.

## Points à trancher ensemble

- [ ] `presence` : on le garde dans le MVP (le panneau « En ligne » du front l'utilise) ou on le passe en bonus ?
- [ ] Format de `messageId` : ULID (triable) ou UUID v4 ?
- [ ] TTL de la table Connections : 2 h proposées.
