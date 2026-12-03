# Codex Prime

## Traceurs

Version du panneau : **2026-12-03**. Inventaire des sources, et non relevé des cookies en production :

| Élément | Déclenchement | Stockage / durée |
| --- | --- | --- |
| Choix du panneau | Enregistrer, accepter, refuser ou Échap | localStorage `codex-prime-consentement` : version, date, expiration, usages ; six mois calendaires maximum, refus compris |
| Application connectée, API R2, Turnstile | Oui pour « Suivi de gestion locative » | Fiches/commentaires côté serveur ; Turnstile et ses stockages effectifs restent à relever en production |
| Connexion Cloudflare Access | Oui puis navigation volontaire vers la connexion | Cookies de session selon configuration Access, non effacés par le panneau |
| Vidéo intégrée | Oui puis bouton « Afficher la vidéo » | Aucune vidéo actuellement ; futur lecteur dans un template inerte |
| Publicité, audience, police distante | Absentes des sources | Aucun ajout |

Voir [cookies.html](cookies.html) pour les destinataires, limites, retrait et stockage par origine. Le libellé « Suivi de gestion locative » est celui demandé ; le dépôt contient un atelier de fiches et commentaires, pas une application locative. Les ressources locales du site et du panneau chargent normalement ; aucun service optionnel ne doit charger avant accord. Les traitements et injections de l’hébergeur restent à contrôler sur le domaine publié.

### Intégration du consentement

`consentement.js` et `consentement.css` sont autonomes, sans dépendance de production. Toutes les pages ont un lien de pied de page avec repli vers `cookies.html` sans JavaScript. Le dialogue natif assure la modalité et le clavier ; son événement `cancel` (Échap) refuse tout. Le retrait recharge la page pour décharger les scripts tiers et annule les requêtes applicatives en cours ; il ne supprime pas les données déjà envoyées ni la session Access. La synchronisation entre onglets et l’expiration pendant une page ouverte sont prises en compte.

Les scripts optionnels doivent rester dans `<template data-consent-service="gestion-locative">`, sans ressource active, préchargement ou préconnexion ailleurs. Une vidéo se déclare avec `<template data-consent-video><iframe src="https://…" title="Titre de la vidéo" allowfullscreen></iframe></template>` : le modèle ne charge rien ; le panneau fournit le bouton. Ne pas utiliser d’iframe active ou de miniature distante hors du modèle. Après une modification de la liste des usages ou services, changer la version du panneau et la documentation.

L’application conserve toutes ses protections serveur Access et Turnstile. Aucun déploiement Worker, changement de ressources ou migration de données n’est nécessaire pour ce panneau.

Site HTML existant : https://codex-prime-crl.pages.dev/ — outils : https://codex-prime-crl.pages.dev/outils.html.

## État de l’exercice R2

Les fiches et les commentaires utilisent R2. La correction de l’étape 1 conserve les 31 outils, leurs identifiants, leurs liens et leurs filtres. Les contrôles automatisés ne remplacent pas la recette sur le site publié.

- Worker : `formation`, https://formation.75000dia.workers.dev.
- Bucket privé Standard : `formation-s4-donnees-codex-prime`, liaison `DATA`. Ne pas activer `r2.dev` ni de domaine public.
- 31 fiches avec identifiants stables `outil-001` à `outil-031`. Les champs de la source A (numéro, nom, URL, catégorie, usage) et B (nom, URL, étape, usage) sont conservés. La source et une date facultative de vérification sont éditables. Les dates des documents d’origine ne sont pas présentées comme une vérification réelle des services.
- `outils/<outilId>.json` : fiche, champs, version et date serveur.
- `commentaires/<outilId>/<UUID>.json` : commentaire, identifiants et date serveur.
- L’initialisation explicite crée seulement les fiches manquantes, avec une condition R2 atomique. Les rechargements ne réécrivent jamais la liste. Chaque mise à jour utilise une version et une condition d’ETag R2 pour refuser l’écrasement concurrent.

## Connexion personnelle avec Cloudflare Access

Seul le propriétaire autorisé peut modifier ou commenter. La consultation directe de l’API du Worker est publique ; les écritures exigent un JWT Access signé ET l’email autorisé, ainsi que Turnstile. CORS et Turnstile ne remplacent pas l’identité.

1. Pour un domaine `pages.dev`, suivre le mécanisme Pages : **Workers & Pages → codex-prime → Settings → General → Enable access policy**. Ouvrir **Manage** sur la règle créée pour les previews. Dans Access → Applications → Configure, retirer le wildcard `*` du sous-domaine afin de cibler exactement `codex-prime-crl.pages.dev` ; ajouter le chemin `api` afin de protéger `/api` et ses sous-chemins (y compris `/api/connexion`) tout en gardant l’accueil et le HTML publics. Renommer l’application si Cloudflare le demande. Réactiver ensuite la protection des previews dans Pages si souhaité : il s’agit d’une autre application. Vérifier les hostnames et chemins finaux dans le tableau de bord.
   Documentation officielle : https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain. Une simple activation de la protection des previews ne protège pas le domaine de production.
2. Ajouter une règle **Allow → Emails** avec uniquement sa propre adresse ; ne pas utiliser Everyone ni une règle Bypass. Activer la connexion par code email si aucun fournisseur d’identité n’est configuré.
3. Relever le domaine d’équipe (forme `nom.cloudflareaccess.com`) et l’Application Audience (AUD).
4. Dans le Worker **formation → Settings → Variables and secrets**, ajouter :
   - `ACCESS_TEAM_DOMAIN` : domaine d’équipe, sans `https://` ni barre finale ;
   - `ACCESS_AUD` : audience exacte de l’application ;
   - `EDITOR_EMAIL` : sa propre adresse autorisée, saisie directement dans Cloudflare ;
   - `TURNSTILE_SECRET_KEY` : **Secret**, déjà ajouté dans l’interface. Aucune valeur secrète dans Git ou le chat.
5. `ALLOWED_ORIGIN`, `TURNSTILE_HOSTNAME`, `TURNSTILE_ACTION` et la liaison `DATA` sont déclarés dans `worker/wrangler.jsonc`. L’environnement `production` conserve le Worker existant `formation` et son bucket. `keep_vars: true` conserve les autres variables du tableau de bord ; aucun secret n’est ajouté au code.
6. Le site utilise une **Pages Function** `functions/api/[[path]].js` qui relaie uniquement au Worker connu et transmet le JWT Access injecté par Cloudflare. Elle permet une session de même origine sans stocker de jeton dans le navigateur. Vérifier que Pages déploie réellement les Functions depuis la racine du dépôt ; un simple hébergement de fichiers sans Functions ne suffit pas.
7. Déployer le site puis le Worker ; cliquer **Se connecter** sur `outils.html`, effectuer la connexion Access puis revenir à la liste. Sans configuration valide, l’API refuse l’écriture (503/401/403). Ne pas contourner ce refus pour terminer l’exercice.

La clé publique du widget Managed est dans `outils-config.js`, liée au hostname `codex-prime-crl.pages.dev` et à l’action `soumission`. Chaque écriture consomme un jeton ; le widget est réinitialisé après un envoi.

## Déploiement depuis GitHub

Conserver la publication Pages reliée au dépôt. Après relecture et fusion vers `main`, le workflow manuel **Tester et déployer l’API R2** installe avec `npm ci`, exécute les tests et compile avant déploiement. Les PR exécutent les contrôles sans déploiement. Les fichiers verrouillés sont versionnés.

Créer l’environnement GitHub `formation`. Dans ses secrets/variables (ou au niveau dépôt) :

- Secret `CLOUDFLARE_API_TOKEN` : jeton limité aux droits nécessaires au déploiement du Worker et à sa liaison R2, saisi directement dans GitHub.
- Variable `CLOUDFLARE_ACCOUNT_ID` : identifiant du compte.

Le jeton de déploiement reste chez Cloudflare et dans GitHub Secrets ; le secret Turnstile reste dans le Worker et le gestionnaire de mots de passe ; les fiches et commentaires restent dans R2 privé. Aucune clé S3 n’est nécessaire.

## Procédure de validation en production

1. Se connecter puis utiliser **Initialiser les fiches dans R2**. Répéter : aucune fiche existante ne doit être remplacée.
2. Modifier chaque champ d’un outil A (y compris nom, URL, numéro/catégorie ou étape, source et date facultative). Recharger depuis R2 : tout persiste, l’identifiant reste identique et B reste inchangé. Rechercher et filtrer.
3. Ajouter deux textes distincts à A, recharger puis vérifier deux objets sous `commentaires/<id de A>/`, aucun sous B. Vérifier la fiche `outils/<id de A>.json` dans R2.
4. **Contrôles serveur → Tester les refus** : URL invalide, nom vide et commentaire vide donnent 400 ; écriture sans JWT donne 401/403. Les appels atteignent l’API, sans utiliser la validation HTML. L’outil compare les données avant/après. Contrôler aussi les objets directement dans R2.
5. Ouvrir la même fiche dans deux onglets. Enregistrer dans le premier, puis dans le second sans recharger : 409. La première écriture persiste. Ce refus utilise aussi une condition atomique R2, pas seulement une comparaison préalable.
6. Déconnexion Access : `/cdn-cgi/access/logout`. Une requête sans session doit être refusée. Tester une connexion avec une autre adresse : elle doit être refusée par la règle Access et par le Worker si un autre JWT lui parvient.
7. Conserver des preuves sans données personnelles ; nettoyer les commentaires fictifs inutiles depuis R2, vérifier la consommation puis révoquer le jeton Cloudflare temporaire avant de supprimer sa copie GitHub.

## Tests de développement

Dans `worker` : `npm ci`, `npm test`, `npm run check`. Ils peuvent tourner dans GitHub Actions, sans terminal local étudiant. Tests API avec R2 simulé : persistance, tous les champs, pagination, initialisation idempotente, commentaires distincts, refus sans mutation, concurrence simultanée, JWT cryptographique et Turnstile. Ces tests ne prouvent pas l’accès au bucket de production : les étapes ci-dessus restent nécessaires.

## Organisation de l’étape 1

```text
codex-prime/
├── Readme.md
├── index.html
├── outils.html
├── outils-app.js
├── outils-config.js
├── worker/
│   ├── index.js
│   ├── wrangler.jsonc
│   ├── package.json
│   ├── package-lock.json
│   ├── src/
│   │   ├── initial-tools.js
│   │   └── champs.js
│   └── test/
├── functions/api/[[path]].js
└── .github/workflows/deploy-worker.yml
```

Le nom demandé dans la configuration par défaut est `codex-prime-api`. Le déploiement de production utilise explicitement `--env production`, qui cible le Worker déjà existant `formation`. Son adresse, le relais Pages, la liaison DATA, le bucket et les réglages Access/Turnstile existants sont conservés. Ne pas supprimer ni recréer ces ressources.

## Tous les champs réels

- 25 outils de la source A : `numero`, `nom`, `url`, `categorie`, `description`, `source`, `dateVerification`.
- 6 outils de la source B : `nom`, `url`, `etape`, `description`, `source`, `dateVerification`.
- Métadonnées techniques : `outilId`, `groupe`, `version`, `updatedAt` et, après initialisation ou enregistrement, `typesChamps`. Elles ne sont pas proposées comme champs éditables.
- Tous les champs supplémentaires déjà présents dans `champs` sont préremplis. Une case garde un booléen ; un nombre reste un nombre ; les listes, objets et valeurs null utilisent une saisie JSON qui garde leur type. Les dates sont conservées sous forme de chaînes ISO, format adapté au JSON, avec validation calendaire. Les anciens objets sans métadonnées de type restent lisibles. Un champ date vidé garde son type après enregistrement.
- Limites serveur : 2 500 caractères par texte, 50 éléments par liste, 50 propriétés par objet, 5 niveaux d’imbrication et 16 Kio pour une requête JSON entière. Un commentaire est limité à 4 000 caractères. Les URL doivent utiliser HTTP ou HTTPS, sans identifiant ni mot de passe.

## Chargement et conservation

La lecture `GET /api/outils` renvoie les fiches et les commentaires ; ils sont chargés à l’ouverture de la page après connexion, sans attendre l’ouverture des sections. Pendant un déploiement séparé du site et du Worker, la page reconnaît aussi l’ancien format de réponse et lit immédiatement les commentaires par outil. Chaque outil garde son formulaire et sa propre liste de commentaires. La recherche et les filtres restent disponibles.

Une initialisation partielle laisse les 31 outils visibles et peut être complétée avec le bouton d’initialisation. Le Worker crée uniquement les fiches manquantes : aucune donnée existante n’est remplacée. Changer un nom ou une URL ne change pas `outilId` et ne déplace aucun commentaire. Les conflits de version et d’ETag donnent 409.

## Vérifications et réglages

La suite est exécutée en ligne par GitHub Actions avec Node.js 24. Elle couvre notamment les 31 outils, leurs 62 formulaires (édition et commentaire), deux commentaires distincts par outil dans les jeux de test, les champs des deux groupes, les types personnalisés, les refus serveur, les conflits et le changement d’URL après création de commentaires. Le test du runtime emploie une R2 éphémère émulée par workerd ; il ne se connecte pas au bucket de production. jsdom est une dépendance de développement, sans framework ajouté au site.

La lecture du compte Cloudflare a confirmé l’existence de `formation`, de `formation-s4-donnees-codex-prime`, du projet Pages `codex-prime` sur `main` avec Functions, ainsi que la présence des réglages Access et Turnstile dans le Worker. Aucune valeur secrète n’a été lue ni copiée dans Git. Cette présence ne prouve pas une connexion utilisateur réussie.

Avant la mise en production, relire la pull request et vérifier ses contrôles. Le workflow manuel utilise l’environnement GitHub existant `formation` ; vérifier que son secret `CLOUDFLARE_API_TOKEN` et sa variable `CLOUDFLARE_ACCOUNT_ID` sont encore disponibles. Déployer le Worker corrigé puis la page et la Pages Function, et effectuer la recette de persistance sur le site. Ne pas lancer de réinitialisation forcée et ne supprimer aucun objet R2.

## Contrôle Cloudflare des étapes 3 à 5

Contrôle en lecture du 2 décembre 2026 : le bucket `formation-s4-donnees-codex-prime` est en classe Standard, localisation `WEUR`, juridiction `default`. Son accès `r2.dev` est désactivé et aucun domaine personnalisé public n’est configuré. `WEUR` ne signifie pas juridiction `eu` ; ne pas ajouter `jurisdiction: "eu"` à la liaison d’un bucket existant de juridiction différente.

La liaison `DATA` du Worker `formation` pointe sur ce bucket. Le code publié de `formation` contient déjà l’API des outils, le stockage R2, la validation Access et Turnstile ; il ne s’agit pas du site Pages relié à GitHub. L’écart de nom avec le Worker `codex-prime-api` de l’énoncé est explicite et l’environnement de production garde `formation` pour conserver l’installation existante.

Le widget Turnstile `codex-prime`, mode Managed, autorise exactement `codex-prime-crl.pages.dev`. Sa clé publique correspond à `outils-config.js`, l’action vaut `soumission` et le secret serveur est présent. Aucun de ces réglages n’a été modifié. La vérification d’un véritable parcours connecté reste à effectuer après déploiement.

