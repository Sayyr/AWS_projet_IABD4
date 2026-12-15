# Hodhod — Serverless Chat

Messagerie instantanée à plusieurs salons, sans serveur administré, sur AWS
(projet Cloud & Data, ESGI IA-BD 2026-2027).

Navigateur → CloudFront/S3 (front) → Cognito (JWT) → API Gateway WebSocket → Lambdas → DynamoDB,
puis DynamoDB Streams → Lambda archive → data lake S3 → Glue + Athena.

## Dépôt

| Dossier                    | Contenu                                                                   |
| -------------------------- | ------------------------------------------------------------------------- |
| [`frontend/`](frontend/)   | Application React + TypeScript. Tourne en mode simulé tant que le back n'est pas branché. |
| [`docs/`](docs/)           | Document de projet, todolist, [contrat WebSocket](docs/websocket-contract.md) |
| `shared/`                  | Contrat WebSocket en Rust, types TypeScript générés par ts-rs             |
| `lambdas/`                 | Une Lambda Rust par route                                                 |
| `template.yaml`            | Infrastructure AWS SAM (région eu-north-1)                                |

## Démarrage rapide

```bash
cd frontend
npm install
npm run dev
```

Puis « Utiliser le compte démo » sur la page de connexion. Voir [`frontend/README.md`](frontend/README.md).
