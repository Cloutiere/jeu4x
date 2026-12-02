# HANDOFF-LABO-MUSIQUE — Labo de composition : partitions en données + synthé Web Audio (tranche 1 du chapitre audio)

**Mission d'implémentation — canon Erik 02/12 (discussion musique IA vs Suno : la musique sera composée-par-code, PAS générée par un modèle audio ; position Steam : pas de contenu « généré IA » au sens Suno, partitions originales assistées par code — consigné à `assets-src/LICENSES.md` au moment de la soumission).**

⚠ **Canon une-seule-mission** : DECLARATION-OPPORTUNISTE (`2ad06db`) doit être poussée et vérifiée AVANT de lancer celle-ci. Ne rien commencer tant qu'Erik n'a pas donné le feu vert de lancement.

## 0. Préalables

- Baseline : suites vertes (rules / server / web / jev-port), `schemaVersion` 28. `git status` avant de commencer (fichiers non trackés d'Erik : jamais touchés).
- Pièges : **AudioContext exige un geste utilisateur** (autoplay policy — le labo ne joue qu'après un clic, prévoir l'état « cliquer pour activer le son ») ; Vite 5174 (5173 = LDVELH) ; UN SEUL worker 8787 inutile ici (labo client pur, zéro serveur) ; viewport 1280×720 pour les captures ; Vite HMR vieux code → rechargement complet.
- Aucun toucher moteur (`packages/rules`), serveur, protocole : `schemaVersion` inchangée, coût Jev nul.

## 1. Contexte (en 60 secondes)

Le jeu n'a ni musique ni effets sonores. Décision Erik : composition **par code** — les partitions vivent en données éditables (`musique.json` : notes, accords, tempo, instruments), un petit synthé Web Audio les joue. Avantages canon : poids dérisoire, éditable sans regénérer, déterministe, calibrage à l'atelier à l'oreille. La composition est écrite par l'agent d'implémentation (GLM) directement en données — zéro appel API supplémentaire. Tranche 1 = le LABO SEUL (jugement à l'oreille) ; l'intégration au jeu est la tranche 2, NON COMMENCÉE.

## 2. Décisions tranchées (défauts fixés — veto Erik possible)

| # | Décision |
|---|---|
| D1 | Composition par code (partitions = données), pas de modèle audio génératif — position Steam consignée |
| D2 | **Zéro asset externe en tranche 1** : synthèse Web Audio pure (oscillateurs, enveloppes, réverbe simple par convolution générée) — pas de SoundFonts ni de fichiers audio ; les SoundFonts libres (licence consignée) sont la tranche 2+ SI l'oreille d'Erik les réclame |
| D3 | **3 thèmes d'essai** : Menu (accueillant, majestueux) · Ère ancienne (modale, lyre/percussions suggérées) · Ère médiévale (diatonique, nappes) — chaque thème 60-90 s en boucle propre (sans couture audible) |
| D4 | Format de partition : `apps/web/src/lib/musique/partitions.json` — `{theme: {tempo, gamme, mesures: [{accord, motif: [{pitch, duree, vel}], timbre}]}}` — lisible et éditable sans code |
| D5 | Labo `#/labo-musique` (client pur, style des autres labos — fond sombre scopé, ⚠ jamais `:global(html, body)` — test `pas-global-html-body.test.ts` bannit) : sélecteur de thème, play/stop/boucle, **volume musique + tempo ×0,75/×1/×1,25** pour le calibrage à l'oreille, affichage de la partition courante (mesures) |
| D6 | Zéro intégration jeu : rien dans GameView/lobby ; le service d'écoute d'événements moteur = tranche 2 |
| D7 | Licence/documentation : la composition est originale (assistée par code) — mention dans `assets-src/LICENSES.md` préparée en commentaire, finalisée à la soumission Steam |

## 3. Mission

1. **L1 moteur de lecture** (`apps/web/src/lib/musique/lecteur.ts`) : scheduler Web Audio déterministe (look-ahead, boucle sans couture), timbres de synthèse simples (au moins : nappe, pluck/pincé, percussion douce — paramétriques), gain maître + par thème. Fonctions pures de séquencement testables hors AudioContext (le scheduling calcule, une façade mince émet — miroir de l'architecture FSM de FLUIDITE-SELECTION).
2. **L2 partitions** (`partitions.json` + type TS) : les 3 thèmes de D3, composés par l'agent avec de vraies structures musicales (progression d'accords cohérente, motif repris/varie, cadences propres — PAS du bruit aléatoire ; gamme modale par ère, tempo 70-100). Chaque thème s'écoute comme une pièce, pas comme une boucle d'essai.
3. **L3 labo UI** (`apps/web/src/pages/LaboMusique.svelte` + route `#/labo-musique` dans `App.svelte`) : D5, style cohérent avec LaboCulture/LaboRendu (panneaux sombres liseré or), état « cliquer pour activer l'audio » (D-piège autoplay), métronome visuel optionnel.
4. **L4 tests** (`apps/web/tests/`) : séquencement pur (durées cumulées, boucle sans gap/chevauchement, tempo ×0,75/×1,25 change bien les timings, gain borné), intégrité `partitions.json` (3 thèmes, champs requis, pitches dans la gamme déclarée), le labo se monte sans erreur (miroir des autres labos). Suite web complète verte + svelte-check 0 erreur.
5. **L5 captures** : le labo (thème sélectionné, transport visible) AVANT tout commit — règle d'Erik. L'ÉVALUATION MUSICALE est celle d'Erik à l'oreille (arrêt-pour-approbation) : le labo doit permettre d'écouter les 3 thèmes en 30 secondes.

## 4. Critères d'acceptation

1. Suite web verte (aucune assertion changée), svelte-check 0, typecheck vert ; `schemaVersion` 28 ; zéro modif moteur/serveur.
2. Le labo joue les 3 thèmes en boucle propre (aucun clic audible au raccord), contrôles volume/tempo fonctionnels.
3. Test anti-`:global(html/body)` toujours vert.
4. Captures locales dans `devtmp/captures-labo-musique/`.
5. `git status` propre ; commit citant LABO-MUSIQUE + D1-D7 ; CI/Deploy vérifiés via API + prod 200 après push sur feu vert d'Erik.
6. Rapport `REPORT-LABO-MUSIQUE.md` : structure des partitions, choix de composition par thème (gamme, tempo, intentions — pour qu'Erik puisse veto par thème), arrêt-pour-approbation.

## 5. Périmètre interdit

- **Aucune intégration au jeu** (GameView, lobby, événements moteur → sons) : tranche 2, au backlog avec la musique par ère complète et les SFX (liste D3 discutée le 02/12, à cadrer ensuite).
- Aucun asset audio binaire (D2), aucun SoundFont en tranche 1, aucune dépendance npm de synthèse (Web Audio natif).
- Aucun toucher au moteur, au serveur, aux difficultés du bot, au condensé Jev.
- Fichiers non trackés d'Erik : jamais touchés.

## 6. Fin de session

Rapport + captures → **arrêt-pour-approbation à l'OREILLE** : Erik écoute les 3 thèmes au labo (local ou prod), veto/compliments par thème, puis fait pousser s'il est satisfait. Les verdicts d'oreille ouvrent des itérations de composition ( mêmes partitions, révision par thème) — c'est le calibrage canon. Ne rien pousser sans feu vert.
