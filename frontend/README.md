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

## Brancher le vrai back

1. Copier `.env.example` en `.env.local` et renseigner `VITE_WS_URL` (sortie du template SAM) : le transport
   WebSocket réel ([`services/chat/transport.ts`](src/services/chat/transport.ts)) est alors utilisé à la place
   du mock.
2. Écrire `createCognitoAuth()` qui implémente [`AuthService`](src/services/auth/AuthService.ts) et la sélectionner
   dans [`services/auth/index.ts`](src/services/auth/index.ts).
3. Activité : remplacer `fetchActivityReport()` ([`services/analytics.ts`](src/services/analytics.ts)) par un appel
   à l'endpoint qui lance les requêtes Athena.

L'UI ne dépend que de ces interfaces : aucun composant n'est à modifier.

**Déploiement S3 + CloudFront (feature 11)** : le routage se fait côté navigateur (`/chat/general`…). La
distribution CloudFront doit donc renvoyer `/index.html` avec un code 200 pour les erreurs 403 et 404
(*custom error responses*).

## Organisation

```
src/
  types/contract.ts     contrat WebSocket (source : docs/websocket-contract.md)
  services/
    auth/               interface AuthService + implémentation simulée
    chat/               ChatClient (reconnexion, rejoin) + transports
    mock/               faux back WebSocket + données fictives
    analytics.ts        données de la page Activité
    nodes.ts            nodes relais (expérimental)
    upload.ts           envoi d'images (bonus)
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

| Route                   | Écran                                    | Todolist         |
| ----------------------- | ---------------------------------------- | ---------------- |
| `/connexion`            | Connexion (+ compte démo en mode simulé) | feature 3        |
| `/inscription`          | Inscription                              | feature 3        |
| `/confirmation`         | Code de confirmation Cognito             | feature 3        |
| `/mot-de-passe-oublie`  | Réinitialisation du mot de passe         | —                |
| `/chat/:roomId`         | Salons, fil, saisie, membres, frappe     | features 6, 8, 10 |
| `/activite`             | Tableau de bord Athena                   | feature 13       |
| `/nodes`                | Nodes relais (expérimental)              | piste d'évolution |
