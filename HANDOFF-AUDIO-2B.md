# HANDOFF-AUDIO-2B — Musique par ère en partie (tranche 2b du chapitre audio)

**Mission d'implémentation — cadrage VALIDÉ par Erik le 04/12 : la musique en partie suit l'ÈRE DE LA NATION DU JOUEUR seulement (miroir CivRev), volume −30 % par rapport au réglage du lobby.** Canon Erik 02/12 toujours en vigueur : composition par code, partitions en données, zéro asset binaire, zéro modèle audio génératif. Les 4 thèmes d'ère existent déjà et sont validés à l'oreille — cette tranche est du CÂBLAGE, pas de la composition.

## 0. Préalables

- Docs à lire : `docs/historique/handoffs/HANDOFF-AUDIO-2A.md` (socle : service `audio-app.ts`, `entrerEcran('accueil'|'partie')`, fondu, réglages persistés) ; `docs/historique/rapports/REPORT-LABO-MUSIQUE.md` (les 4 thèmes d'ère, leurs caractères) ; `RULES.md` R-90 (ères techs).
- Code : `apps/web/src/lib/musique/audio-app.ts` (le socle 2a), `lecteur.ts` (réutilisé TEL QUEL), `partitions.json` (thèmes `ancienne`, `medievale`, `industrielle`, `moderne`), `Game.svelte` / GameView (où vit l'état de partie filtré), `packages/rules/src/types.ts:158` (`TechEra` = `ancienne | medievale | industrielle | moderne` — les 4 clés de thème existent déjà, même nommage).
- Baseline : suites vertes (web **824**), `schemaVersion` 28. `git status` avant de commencer.
- Pièges : autoplay policy (l'audio est déjà déverrouillé au premier geste — la partie ne doit PAS exiger un second clic : si le joueur entre en partie sans jamais avoir cliqué, même règle D2 de la 2a — bandeau/bouton discret) ; jamais `:global(html/body)` ; captures AVANT commit ; le sens du temps en partie = l'ère du joueur TELLE QUE L'ÉTAT FILTRÉ la porte (fog canon — l'ère de sa nation, jamais celle d'un rival).

## 1. Contexte (en 60 secondes)

La 2a a posé le socle : musique aux écrans d'accueil (thème Menu), réglages persistés, fondu de sortie en entrant en partie (silence aujourd'hui). La 2b fait entrer les 4 thèmes d'ère validés dans la partie : quand tu joues, tu entends la musique de TON ère actuelle, et elle change quand TU passes à l'ère suivante. C'est le miroir CivRev — la bande-son raconte la progression de l'empire.

## 2. Décisions tranchées (VALIDÉES Erik 04/12 + défauts du pilot — veto possible)

| # | Décision | Valeur |
|---|---|---|
| D1 | Quelle ère | **L'ère de la nation du JOUEUR** (état filtré), jamais celle d'un rival. Multi-sièges : chaque client joue SA propre ère |
| D2 | Volume en partie | **Volume musique du réglage × 0,70** (le −30 % validé) ; le réglage curseur reste maître (monter le curseur monte la partie) ; mute reste total |
| D3 | Table ère→thème | Data-driven : petite table `{ancienne:'ancienne', medievale:'medievale', industrielle:'industrielle', moderne:'moderne'}` (`audio.json` ou constante dans `audio-app.ts` à côté de `CLE_REGLAGES_AUDIO`) — renommer un thème plus tard = éditer la table |
| D4 | Transitions | **Fondu enchaîné** (~2 s) à l'entrée dans une nouvelle ère : l'ancien thème s'éteint pendant que le nouveau monte. AUCUNE coupure sèche, aucun restart de thème identique (changer d'ère vers la même clé = ne rien faire) |
| D5 | Événement de changement | Le client détecte le passage d'ère **dans l'état filtré reçu** (l'ère du joueur change entre deux tours reçus) — zéro modif moteur, zéro nouvel événement serveur. Reprise d'une partie en cours (chargement, retour au lobby→partie) : le thème de l'ère ACTUELLE démarre directement (pas de défilé des ères passées) |
| D6 | Écran attente | La salle d'attente reste sur le thème Menu (2a) ; c'est l'entrée en PARTIE qui déclenche l'ère |
| D7 | Fin de partie | Victoire/défaite → le thème courant s'achève en fondu (pas de jingle en 2b — les stingers sont 2c) ; retour au lobby = thème Menu revient (le socle 2a le fait déjà) |

## 3. Mission

1. **L1 service** (`audio-app.ts` étendu) : `entrerEcran('partie', {ere})` + `changerEre(ere)` — machine d'état pure étendue (ère courante, volume 2b = réglage × 0,70), fondu enchaîné via le `setTargetAtTime` existant du lecteur (aucune modif lecteur/séquenceur attendue ; si une modif paraît nécessaire → arrêt-pour-approbation). Le mute est respecté en toutes circonstances.
2. **L2 câblage GameView** : au montage de la partie, lire l'ère du joueur dans l'état filtré → `entrerEcran('partie', {ere})` ; à chaque mise à jour d'état reçue, si l'ère du joueur a changé → `changerEre(ere)` (D4/D5). UN point de câblage, au même endroit que le `$effect` de route posé en 2a.
3. **L3 tests** (`apps/web/tests/`, étendre `audio-app.test.ts`) : machine d'état pure — entrée en partie = ère actuelle directe (D5), changement d'ère = fondu enchaîné une fois (pas de double fondu si l'état re-broadcast la même ère), même ère = aucune action, volume = réglage × 0,70 exactement, mute tue tout, retour accueil = thème Menu au volume pleine réglage (le ×0,70 ne contamine PAS le lobby), persistance intacte. Suite web verte + svelte-check 0.
4. **L4 vérification e2e réelle** : partie solo locale (UN SEUL worker 8787 + Vite 5174), compléter assez de techs pour changer d'ère (god mode si besoin) et vérifier le fondu enchaîné + le volume ; captures AVANT commit dans `devtmp/captures-audio-2b/` (les captures sonores restent impossibles — vérifier par DOM/état comme en 2a, l'écoute réelle = arrêt Erik).
5. **L5 déploiement** : suites complètes → commit citant AUDIO-2B + D1-D7 → push sur feu vert d'Erik → CI/Deploy via API + prod 200.

## 4. Critères d'acceptation

1. En partie, la musique = thème de l'ère courante du joueur, au volume réglage × 0,70 ; passage d'ère = fondu enchaîné sans coupure ni redémarrage du même thème.
2. Reprise d'une partie déjà en ère avancée = le bon thème démarre direct. Retour au lobby = Menu revient au volume pleine réglage.
3. Mute gagne toujours ; le réglage curseur reste maître du volume en partie.
4. Zéro modif `lecteur.ts`/`sequenceur.ts`/moteur/serveur, `schemaVersion` 28, zéro dépendance, zéro asset.
5. Suite web verte (aucune assertion changée), svelte-check 0, anti-`:global` vert.
6. `git status` propre ; rapport `REPORT-AUDIO-2B.md` (racine) : câblage, captures, arrêt-pour-approbation à l'oreille (les 4 thèmes entendus en conditions réelles — c'est LE verdict du chapitre).

## 5. Périmètre interdit

- **2c (SFX)** : aucun effet sonore, aucun stinger de victoire/défaite, le curseur « Volume effets » du popover reste grisé.
- Aucune modulation d'ambiance selon l'action (siège/tension) — tranche 3, backlog.
- Aucun nouveau thème/timbre/SoundFont ; le thème Menu ne joue JAMAIS en partie (D7).
- Aucune modif moteur/serveur/protocole, aucune info d'ère d'un rival utilisée (fog).
- Fichiers non trackés d'Erik : jamais touchés.

## 6. Fin de session

Rapport + captures → **arrêt-pour-approbation à l'OREILLE en conditions réelles** (Erik joue une partie, monte les ères, écoute les transitions) → feu vert → push → CI/Deploy + prod 200. Rappeler dans le rapport ce qui reste : 2c SFX (liste 10-15 sons à veto par item), tranche 3 (ambiances, stingers).
