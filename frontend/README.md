# Hodhod — front

Application React + TypeScript (Vite), servie en statique par S3 + CloudFront.

```bash
npm ci
npm run dev        # http://localhost:5173
npm run build      # sortie statique dans dist/
npm run lint       # oxlint
npm run format     # prettier
```

## Brancher le front en local

Le front a besoin du back déployé. Depuis la racine du dépôt, `python3 scripts/deploy_front.py --local` écrit
`.env.local` avec les sorties du stack ; sans accès AWS, copier `.env.example` et remplir les valeurs à la main.
Relancer ensuite `npm run dev` : Vite ne lit ce fichier qu'au démarrage.

La session est propre à chaque onglet : deux onglets avec deux comptes suffisent pour tester à deux. Le bouton
« Simuler une coupure » ferme le vrai WebSocket ; le client se reconnecte avec un délai croissant, puis rejoint à
nouveau le salon.

## Mise en ligne

`python3 scripts/deploy_front.py` depuis la racine : lit les sorties du stack, construit le front, l'envoie dans S3
et invalide CloudFront. CloudFront renvoie `/index.html` pour les routes gérées par le navigateur (`/chat/general`…).

## Organisation

```
src/
  types/contract.ts     contrat WebSocket (types générés depuis shared/src/lib.rs)
  services/
    auth/               interface AuthService, implémentation Cognito
    chat/               ChatClient (reconnexion, rejoin) + transport WebSocket
    analytics.ts        données de la page Activité (API → Athena)
    upload.ts           réduction puis envoi d'images vers S3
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

| Route                  | Écran                                |
| ---------------------- | ------------------------------------ |
| `/connexion`           | Connexion                            |
| `/inscription`         | Inscription                          |
| `/confirmation`        | Code de confirmation Cognito         |
| `/mot-de-passe-oublie` | Réinitialisation du mot de passe     |
| `/chat/:roomId`        | Salons, fil, saisie, membres, frappe |
| `/activite`            | Tableau de bord (requêtes Athena)    |
