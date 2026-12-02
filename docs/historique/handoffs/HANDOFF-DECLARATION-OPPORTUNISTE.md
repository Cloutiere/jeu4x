# HANDOFF-DECLARATION-OPPORTUNISTE — Jev ne déclare la guerre que sur une opportunité VUE (canon Erik 16/11)

**Mission d'implémentation — doctrine VALIDÉE par Erik le 16/11 (cas ZGFV42 : déclaration aveugle t22 sur un rival jamais rencontré).** Elle abroge DEUX votes antérieurs, explicitement : le **cas aveugle** de JEV-DECISIONNEL D3 (31/10) et « cible aveugle » d'IT4B. Spec de contexte : dumps `devtmp/etat-ZGFV42.json` + `devtmp/jev-ZGFV42-t*.json` (le diagnostic complet est dans la conversation de pilotage, résumé §1). Toute envie d'élargir le périmètre = arrêt-pour-approbation.

## 0. Préalables

- Docs à lire : `RULES.md` R-62 (fog filtré serveur), R-190 (gate d'attaque — JAMAIS modifié), R-121/R-122 ; code : `apps/server/src/jev/joueur.ts` (fonctions `declarationMechanique` ~:963, `cibleGuerreTotale` ~:940, `cibleEcrasement` ~:985, `blocDiplomatie` ~:200, `signalDominationMechanique` ~:917, `majRencontres` ~:115), `condense.ts` (`blocVictoire` ~:297).
- Baseline : suites vertes (rules 1229 / server 544 / web **794** / jev-port 52), `schemaVersion` 28. `git status` avant de commencer. Bancs via tsx, cache `.vite` racine purgé avant re-mesure, UN SEUL worker 8787.
- ⚠ Miroir harnais bit-à-bit : `declarationMechanique` a un miroir dans `sableuse/src/joueur.mjs` — TOUTE modif du moteur doit être répliquée au harnais et les tests croisés (tests croisés 18 verts) doivent rester verts.

## 1. Contexte — ce qui s'est passé (le bogue de design, pas de code)

ZGFV42 : Jev a déclaré la guerre t22 à Erik **jamais rencontré** (`rencontreTour: null`, capitale à 99), via le cas aveugle de `declarationMechanique`, déclenché par un signal « écart de villes » qui comptait 2 villes contre **0 villes visibles** (fog-honnête mais faux). Le condensé fuyait aussi des méta-joueurs hors fog : **techs exactes, ère, trésorerie, jalons** du rival. Canon Erik 16/11 : « il ne sait pas qu'il existe » tant qu'il ne l'a pas vu ; il ne sait de lui que ce qu'il voit ; déclarer = décider de capturer UNE ville précise vue et mal tenie, en pouvant encaisser la guerre totale.

## 2. Décisions tranchées (VALIDÉES Erik 16/11 — défauts fixés)

| # | Décision |
|---|---|
| D1 | **Contact obligatoire** : toute déclaration mécanique (domination ET écrasement) exige `rencontreTour != null` + délai `delaiGuerreApresRencontre` (10 tours, existant). Le cas aveugle est SUPPRIMÉ (`autoriserAveugle` disparaît — plus aucun chemin aveugle). |
| D2 | **Avant rencontre, le condensé ne donne sur un rival que `{id, civ}`** — zéro techs, ère, trésorerie, jalons, forces, distance. |
| D3 | **Après rencontre**, restent publics (miroir écran classements CivRev) : ère, **jalons** culturels, **composants** vaisseau (comptés sur villes visibles seulement — déjà le cas), **merveilles** (idem). **SORTENT définitivement : la liste des techs exactes ET la trésorerie.** La force reste « unités visibles + leur TYPE » (le type = le niveau technologique militaire — pas la liste des techs civiles). |
| D4 | **Déclaration d'opportunité** : la déclaration mécanique exige UNE ville ennemie VISIBLE qualifiée par les 4 conditions C1-C4 ci-dessous. Sans opportunité → pas de déclaration ; le mode domination attend (explorer/produire). |
| D5 | Le signal `signalDominationMechanique` reste fog-honnête (compte les villes visibles) mais n'est plus SUFFISANT à déclarer — il n'oriente que la question `finPartie` (choix de voie), inchangée. |

## 3. Les 4 conditions d'opportunité (C1-C4, la fonction `opportuneConquete`)

Nouvelle fonction **pure** (`opportunite.ts` ou dans `joueur.ts`, tri R-81, data-driven) appelée par `declarationMechanique` APRÈS D1 : `opportuneConquete(condense, etatFiltre, moi, memo, seuils)` → `{ villeId, case, marcheTours, espéranceAssaut, survivabilite } | null`.

- **C1** : rival rencontré + délai 10 tours (reprend `memo.rencontres`).
- **C2** : cible = une ville de `villesEnnemuesVisibles` (jamais une ville « déduite ») — cible la mieux classée.
- **C3 — Guerre éclair** : distance de marche depuis ma combattante la plus proche ≤ `eclairMarcheTours` (défaut **5**, table `bot.json` section `declaration`, BFS wrap `hexDistanceW`/chemin de marche réel — pas la distance à vol d'oiseau si un chemin terrestre n'existe pas) ET l'espérance d'assaut de cette ville est positive — réutiliser le calcul existant du gate (défense de ville : garnison + fortification + bonus bâtiments + 0,25, via `forcesProspectives`/`combatStrengthsOf` — NE PAS dupliquer la formule).
- **C4 — Survivabilité guerre totale** : (ma force totale − force engagée dans l'assaut) vs (leur force restante estimée = leurs unités visibles − défenseurs de la ville ciblée) → rapport ≥ `survivabiliteMin` (défaut **1,0**, table).
- Ordre des candidats : espérance d'assaut puis marche courte puis id — déterministe.
- **Ligne d'analyse au condensé** : quand une opportunité existe (même sous le seuil de déclaration), une entrée `opportuniteConquete` rejoint le condensé (« ville c3 à 3 tours de marche, garnison estimée 1 guerrier, espérance positive, survivabilité 1,4× ») — Jev la voit, Zii pourra la raconter, le journal l'audite. Économie : UNE ligne, calcul déjà fait pour la déclaration (tarif input-only : chiffrer la croissance au rapport).

## 4. Mission

1. **L1 moteur** (`joueur.ts`) : D1 (suppression du chemin aveugle dans `cibleGuerreTotale`/`cibleEcrasement`/`declarationMechanique`), D4 (`opportuneConquete` branchée dans `declarationMechanique`), D5 (le signal ne déclare plus seul). Table `bot.json` `declaration: { eclairMarcheTours: 5, survivabiliteMin: 1.0 }`.
2. **L2 condensé** (`condense.ts`) : D2/D3 — `blocDiplomatie` : avant rencontre `{id, civ}` seul ; après rencontre sans `techs` ni `tresorerieApprox` ; `blocVictoire.rivaux` sans trésorerie (jalons/composants/merveilles restent). La ligne `opportuneConquete` au condensé.
3. **L3 miroir harnais** (`sableuse/src/joueur.mjs`) : répliquer bit à bit, tests croisés verts.
4. **L4 tests** (test-first) : reproduction ZGFV42 (jamais rencontré → AUCUNE déclaration, même en mode domination avec signal actif — le cas exact du dump re-simulé) ; déclaration OK avec ville visible + C3+C4 passés ; refus si marche > 5 tours ; refus si survivabilité < 1,0 ; condensé avant/après rencontre (techs/trésorerie absentes, ère/jalons présents après) ; ligne d'analyse présente ; miroir harnais bit-à-bit ; **zéro régression** : les parties du banc existantes ne doivent pas faire ÉMERGER de déclaration qui n'existait pas (les déclarations par contact restent légales).
5. **L5 banc** : bot 40×3 AVANT/APRÈS (zéro collapse, victoires dans le bruit) + banc Jev 10 seeds (budget ≤ 0,60 $) : **0 déclaration sans rencontre** (critère DUR, 10/10), guerres déclenchées = toutes sur ville vue (critère DUR), nombre de guerres (une baisse attendue — la doctrine est plus exigeante ; consigner, ne pas compenser).
6. **L6 déploiement** : suites complètes (turbo racine) → commit (message citant DECLARATION-OPPORTUNISTE + D1-D5 + l'abrogation explicite du vote du 31/10) → push sur feu vert d'Erik → Deploy API + prod 200.

## 5. Critères d'acceptation

1. ZGFV42 re-simulé : aucune déclaration t22 (et aucune sur toute la partie tant que la rencontre n'a pas eu lieu).
2. Banc Jev 10/10 : 0 guerre sans rencontre ; chaque guerre = ville vue + C3/C4 passés (vérifiable au journal `opportuneConquete`).
3. Banc bot 40×3 : zéro collapse, pas de régression structurelle ; écart de guerres consigné.
4. Condensé : plus JAMAIS de techs exactes ni de trésorerie d'un rival ; avant rencontre = `{id, civ}` seul ; ligne d'analyse quand opportunité.
5. Coût input Jev chiffré au rapport (attendu : baisse — D2/D3 retirent des octets ; la ligne opportunité en ajoute peu).
6. Suites vertes, tests croisés harnais verts, `schemaVersion` 28, `git status` propre, Deploy SUCCESS + prod 200.
7. Rapport `REPORT-DECLARATION-OPPORTUNISTE.md` → arrêt-pour-approbation.

## 6. Périmètre interdit

- Gate R-190 : jamais modifié (C3 RÉUTILISE son calcul, ne le change pas).
- La question `finPartie` et les voies de victoire : inchangées (D5).
- `majRencontres` : inchangé (correct — la rencontre unité-vue marche).
- Zii (prompts, voix) : non touché — la ligne d'analyse lui arrivera via le condensé existant.
- Les difficultés du bot standard, le harnais hors miroir, l'UI, le moteur de combat.
- Fichiers non trackés d'Erik : jamais touchés.

## 7. Fin de session

Rapport → **arrêt-pour-approbation** : Erik rejoue (Erik vs Jev : la guerre doit désormais suivre une rencontre, et Zii doit pouvoir dire quelle ville il vise) et pousse. Ne rien pousser sans feu vert.
