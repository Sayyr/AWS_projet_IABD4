# Hodhod — front

Application React + TypeScript (Vite), servie en statique par S3 + CloudFront.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # sortie statique dans dist/
npm run lint       # oxlint
npm run format     # prettier
```

## Mode simulé (par défaut)

Tant que `VITE_WS_URL` n'est pas défini, tout tourne dans le navigateur :

- **Auth** : comptes stockés dans `localStorage`, code de confirmation toujours `123456`.
  Compte démo : `demo@hodhod.dev` / `Hodhod2026` (bouton « Utiliser le compte démo »).
- **Chat** : un faux back respecte le [contrat WebSocket](../docs/websocket-contract.md). Les onglets d'un même
  navigateur se parlent via `BroadcastChannel`, et la session est propre à chaque onglet : ouvrez deux onglets,
  connectez-vous avec deux comptes différents et vous avez la démo à deux navigateurs. Des membres fictifs
  répondent de temps en temps.
- **Coupure réseau** : le bouton « Simuler une coupure » ferme le WebSocket. Le client se reconnecte avec un
  délai croissant, puis rejoint à nouveau le salon.
- **Activité** et **Nodes** : jeux de données de démo fixes.

Pour repartir de zéro : vider le `localStorage` du site (clés `hodhod.*`).

## Brancher le vrai back en local

Copier `.env.example` en `.env.local` et renseigner les trois valeurs avec les sorties du stack SAM
(`WebSocketUrl`, `UserPoolId`, `UserPoolClientId`). Le front utilise alors le WebSocket réel
([`transport.ts`](src/services/chat/transport.ts)) et Cognito ([`cognitoAuth.ts`](src/services/auth/cognitoAuth.ts)).

Restent simulés, même en ligne : les pages **Activité** (les vraies requêtes sont dans Athena) et **Nodes**
(piste d'évolution). L'envoi d'images et l'indicateur de frappe n'existent qu'en mode simulé.

## Mise en ligne

`python3 scripts/deploy_front.py` depuis la racine : lit les sorties du stack, construit le front, l'envoie dans S3
et invalide CloudFront. CloudFront renvoie `/index.html` pour les routes gérées par le navigateur (`/chat/general`…).

## Organisation

```
src/
  types/contract.ts     contrat WebSocket (types générés depuis shared/src/lib.rs)
  services/
    auth/               interface AuthService, Cognito et version simulée
    chat/               ChatClient (reconnexion, rejoin) + transports
    mock/               faux back WebSocket + données fictives
    analytics.ts        données de la page Activité
    nodes.ts            nodes relais (expérimental)
    upload.ts           envoi d'images (mode simulé)
  hooks/useChat.ts      état React du salon courant
  context/              session (Auth) et thème
  components/           UI réutilisable (chat/, charts/)
  pages/                un fichier par écran
  styles/               themes.css (variables) + une feuille par zone
```

## Thèmes

Six thèmes dans [`styles/themes.css`](src/styles/themes.css) : sombre, clair, vert empire & beige,
bordeaux & violet, bleu marin & turquoise, orange & jaune. Chaque thème ne définit que des variables CSS. Pour
en ajouter un, il suffit d'un bloc `[data-theme='…']` et d'une entrée dans
[`context/themes.ts`](src/context/themes.ts).

## Pages

| Route                  | Écran                                      |
| ---------------------- | ------------------------------------------ |
| `/connexion`           | Connexion (+ compte démo en mode simulé)   |
| `/inscription`         | Inscription                                |
| `/confirmation`        | Code de confirmation Cognito               |
| `/mot-de-passe-oublie` | Réinitialisation du mot de passe           |
| `/chat/:roomId`        | Salons, fil, saisie, membres, frappe       |
| `/activite`            | Aperçu du tableau de bord (simulé)         |
| `/nodes`               | Nodes relais (expérimental)                |
