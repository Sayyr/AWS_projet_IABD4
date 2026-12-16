# Scénario de la vidéo de démo

Durée visée : **6 à 7 min** (minimum demandé : 5 min). **A** et **B** sont les deux personnes qui présentent.

Fil rouge : *un message tapé dans un navigateur arrive dans l'autre, est conservé, puis devient une donnée
analysable, sans aucun serveur à administrer.*

## Préparation

**Au moins une heure avant**

- [ ] `main` à jour et déployé ; plus personne ne déploie ensuite.
- [ ] Discuter dans les **quatre** salons avec au moins trois comptes (une trentaine de messages crédibles, pas
      de « test »). Sinon, les résultats Athena seront vides ou plats.
- [ ] Ouvrir la page **Activité** et lancer une fois les trois requêtes Athena pour vérifier les résultats.
- [ ] Préparer une photo à envoyer, sans information personnelle.
- [ ] Prévoir une adresse e-mail jamais utilisée pour l'inscription (l'astuce `adresse+demo@gmail.com` marche).

**Juste avant de filmer**

- [ ] Se **reconnecter** sur les deux navigateurs : la session expire au bout d'une heure.
- [ ] Deux fenêtres côte à côte : compte 1 à gauche, compte 2 à droite, toutes deux dans `#general`.
- [ ] Console AWS en région **eu-north-1** (Stockholm), un onglet par étape, dans l'ordre :
      DynamoDB (table `hodhod-messages`), S3 (bucket `hodhod-datalakebucket-…`, dossier `messages/`),
      Athena (workgroup **hodhod**), CloudWatch (logs de la Lambda `SendMessage`), CloudFormation (stack `hodhod`).
- [ ] Couper les notifications. Ne montrer ni mot de passe, ni page de facturation, ni identifiants IAM.

## Déroulé

| Temps | Qui | À l'écran | À dire |
| ----- | --- | --------- | ------ |
| **0:00 – 0:40** | A | Page de connexion du site | Le problème : un chat de promo est très actif quelques heures, puis vide. Un serveur classique se paie et s'entretient en permanence. Ici, aucun serveur : uniquement des services managés. |
| **0:40 – 1:20** | A | Schéma d'architecture | Trois flux : le site (CloudFront, S3), le chat (Cognito, API Gateway WebSocket, Lambda, DynamoDB), les données (Streams, Lambda, S3, Athena). |
| **1:20 – 2:10** | B | Inscription, code reçu par e-mail, connexion | Cognito gère les comptes et délivre un jeton signé. La Lambda `connect` en vérifie la signature ; un jeton falsifié est refusé. |
| **2:10 – 3:20** | A et B | Les deux fenêtres côte à côte | Écrire de chaque côté : « en train d'écrire » s'affiche, puis le message arrive aussitôt en face. Envoyer la photo : elle part directement du navigateur vers S3. Changer de salon : l'historique s'affiche et la liste « En ligne » se met à jour. |
| **3:20 – 3:50** | B | Bouton **Simuler une coupure** | On coupe la connexion : B disparaît de la liste chez A et revient en moins d’une seconde : zoomer sur « En ligne » chez A. Le front se reconnecte seul et rejoint le même salon. |
| **3:50 – 4:40** | A | DynamoDB, puis S3 | Envoyer un message reconnaissable (« démo 42 »). Le retrouver dans `hodhod-messages`, puis, quelques secondes après, dans S3 sous `room=…/date=…/`. La copie passe par DynamoDB Streams, sans ralentir le chat. |
| **4:40 – 5:50** | B | Page **Activité** du site, puis Athena (*Saved queries*) | Messages par salon, heures de pointe, utilisateurs actifs. Cliquer sur « Voir le SQL », puis lancer la même requête dans Athena : mêmes chiffres. Montrer « Data scanned » : quelques Ko. Les analyses ne lisent jamais les tables du chat. |
| **5:50 – 6:20** | A | CloudFormation, puis logs CloudWatch | Tout est décrit dans un seul `template.yaml`, recréé par `sam deploy`. Chaque Lambda a son propre rôle IAM, limité à ses besoins. |
| **6:20 – 6:50** | B | Retour au chat | Limites : une seule région, diffusion pensée pour des salons de taille modeste. Suite : passerelle Meshtastic. |

## En cas de problème

| Symptôme | Réaction |
| -------- | -------- |
| « Reconnexion en cours » qui ne s'arrête pas | Session expirée : se déconnecter puis se reconnecter. |
| Le code d'inscription n'arrive pas | Regarder les spams ; sinon, passer à un compte existant. Cognito limite le nombre d'e-mails par jour. |
| Le message n'est pas encore dans S3 | Attendre une dizaine de secondes et rafraîchir : les messages sont archivés par lots. |
| Les chiffres d'**Activité** ne bougent pas | Les résultats sont réutilisés pendant une minute : attendre, puis « Actualiser ». |
| Athena demande un emplacement de résultats | Mauvais workgroup : choisir **hodhod** en haut à droite. |
| Une console AWS est vide | Mauvaise région : choisir **eu-north-1**. |

Filmer par séquences plutôt qu'en une seule prise : chaque ligne du tableau se tourne et se refait séparément.
