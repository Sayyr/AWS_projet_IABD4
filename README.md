# Hodhod — Serverless Chat

Messagerie instantanée à plusieurs salons, sans serveur administré, sur AWS
(projet Cloud & Data, ESGI IA-BD 2026-2027).

Navigateur → CloudFront/S3 (front) → Cognito (JWT) → API Gateway WebSocket → Lambdas → DynamoDB,
puis DynamoDB Streams → Lambda archive → data lake S3 → Glue + Athena.

## Dépôt

| Dossier                    | Contenu                                                                   |
| -------------------------- | ------------------------------------------------------------------------- |
| [`frontend/`](frontend/)   | Application React + TypeScript                                            |
| [`docs/`](docs/)           | Document de projet avec son annexe technique, [résumé technique d’origine](docs/hodhod-summary.pdf), todolist, [contrat WebSocket](docs/websocket-contract.md), [scénario de démo](docs/demo.md) |
| `shared/`                  | Contrat WebSocket en Rust, types TypeScript générés par ts-rs             |
| `common/`                  | Code commun aux Lambdas (envoi WebSocket, présence, DynamoDB)             |
| `lambdas/`                 | Une Lambda Rust par route, plus `archive` (DynamoDB Streams → S3)         |
| `scripts/`                 | Mise en ligne du front (S3 + CloudFront)                                  |
| `template.yaml`            | Infrastructure AWS SAM (région eu-north-1)                                |

## Démarrage rapide

Le front en local utilise le vrai back, déjà déployé :

```bash
python3 scripts/deploy_front.py --local  # écrit frontend/.env.local avec les sorties du stack
cd frontend
npm ci
npm run dev
```

Voir [`frontend/README.md`](frontend/README.md).

## Déploiement

```bash
sam build && sam deploy          # back, data lake et Athena (stack hodhod, eu-north-1)
python3 scripts/deploy_front.py  # front
```

Le profil AWS `hodhod` est utilisé par défaut ; avec un autre : `sam deploy --profile default` et
`AWS_PROFILE=default python3 scripts/deploy_front.py`. Outils : SAM CLI, Rust, `cargo-zigbuild`, Node.
Le stack est commun : une seule personne déploie à la fois, depuis un `main` à jour.

## Analyses Athena

Chaque message est archivé dans `s3://<DataLakeBucketName>/messages/room=<salon>/date=<AAAA-MM-JJ>/`.
Console Athena (eu-north-1) → workgroup **hodhod** → **Saved queries** : messages par salon, heures de
pointe, utilisateurs actifs. La page « Activité » du site exécute ces trois mêmes requêtes.
