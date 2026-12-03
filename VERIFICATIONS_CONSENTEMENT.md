# Vérifications du consentement — 3 décembre 2026

Base GitHub : `460679c15de4bf23db7fb50efd3dea2620d4aab0`, branche `feat/consentement`. Les autres dossiers de travail ne sont pas modifiés. Aucun changement de Worker, de données R2 ou de configuration d’hébergement.

## Contrôles effectués

35 tests Node.js 24.21.0 réussis : 12 tests ciblés du panneau, 9 tests de page (dont absence de requête sans accord et après retrait), 11 tests d’API avec stockage simulé, 2 tests de proxy et 1 test de structure/inventaire. Vérification syntaxique de `consentement.js` et `outils-app.js` avec `node --check`.

Le panneau est testé avec jsdom 31.0.1 : premier affichage, absence d’écriture avant choix, refus, accord personnalisé, mémorisation, six mois maximum, réouverture, version différente, données invalides, expiration enregistrée dépassée, stockage indisponible, suppression dans un autre onglet et événement `cancel` du dialogue. Le chargeur de ressources instrumenté analyse le véritable HTML Outils et vérifie l’absence de requête optionnelle avant choix et après refus. Ces requêtes sont interceptées ; aucun appel au site ou à Cloudflare n’est effectué.

Un modèle vidéo fictif vérifie l’absence d’iframe active avant accord et la création du lecteur seulement après accord puis clic. Aucune vidéo réelle n’existe dans le dépôt. Les dix pages sont vérifiées pour leurs fichiers locaux, lien de pied de page et absence de ressource distante active hors modèle.

Les tests existants de page sont exécutés avec un accord simulé pour vérifier les 31 outils, formulaires, commentaires et protections inchangées. Le test de l’accueil vérifie son contenu original après retrait des seules insertions du panneau. Les erreurs API affichées par certains tests sont les refus simulés attendus.

## Reproduction

Dans `worker`, après `npm ci` : `npm test`. Le fichier `test/consentement.test.js` inclut les tests du panneau à la racine. Les dépendances de développement existantes ont été réutilisées localement via un résolveur temporaire pour les tests ; aucune dépendance de production ajoutée.

## Limites

Pas de contrôle visuel dans un navigateur réel, de test natif Tab/Échap, de lecteur d’écran ni d’audit RGAA. jsdom simule `showModal` et `close` ; le test `cancel` ne simule pas la frappe physique Échap ni le confinement natif du focus. Les couleurs explicites et le dialogue HTML natif sont en place, mais le rendu et le zoom restent à vérifier.

Le test existant `runtime.test.js` sous workerd n’a pas été exécuté dans ce contrôle. Aucun test de connexion Access, de Turnstile réel, de cookie effectivement posé par Cloudflare, de retrait dans un navigateur réel, ni de publication en production. Le traitement technique de la requête initiale et les injections de l’hébergeur sont hors du contrôle de ces fichiers. Le retrait du panneau ne supprime pas les cookies Access ou les données déjà envoyées.

Le README distant n’avait pas de section « Traceurs » et `cookies.html` n’existait pas. L’inventaire ajouté décrit les sources examinées et signale les stockages tiers restant à relever, sans inventer leurs noms ni leurs durées.
