# REPORT-DECLARATION-OPPORTUNISTE — Jev ne déclare la guerre que sur une opportunité VUE

**Mission livrée — arrêt-pour-approbation.** Canon Erik 16/11 (cas ZGFV42 : déclaration aveugle t22 sur un rival jamais rencontré). **Commit LOCAL `2ad06db`, rien poussé** (§7).

## 1. Ce qui est livré (D1-D5)

| Décision | Livraison |
|---|---|
| **D1 — contact obligatoire** | `cibleGuerreTotale` / `cibleEcrasement` : `autoriserAveugle` SUPPRIMÉ (paramètre et branche) ; exigent `rencontreTour != null` (+ délai 10 pour l'écrasement sans capitale vue). Plus AUCUN chemin aveugle. |
| **D4 — opportunité qualifiée** | Nouvelle fonction PURE `opportuneConquete` (`joueur.ts` ≈ :1000, miroir bit-à-bit `sableuse/src/joueur.mjs`) : C1 contact+délai, C2 ville de l'état FILTRÉ (jamais déduite), C3 guerre éclair (chemin de marche réel `cheminMarche` ≤ `eclairMarcheTours` 5 ET espérance d'assaut > 0,5 via `forcesProspectives`+`combatOdds` — le calcul EXISTANT du gate R-190, zéro formule parallèle ; ville sans garnison visible = p 1), C4 survivabilité ≥ 1,0 (ma force hors assaut vs leurs visibles moins défenseurs). Ordre : espérance desc, marche asc, case — déterministe. `declarationMechanique` l'exige pour la domination ET l'écrasement ; snapshot journal = `{ cible, ville, tour, rapport, opportunite }` (Zii peut dire quelle ville il vise). |
| **D5 — signal non suffisant** | `signalDominationMechanique` intouché — il n'oriente que la question `finPartie` (inchangée). Sans opportunité, la déclaration mécanique ne part pas, le mode domination attend. |
| **D2 — avant rencontre `{id, civ}` seul** | `blocDiplomatie` : avant `rencontreTour`, un rival = `{id, civ}` — zéro ère/techs/forces/distance/provocations. Même gate sur `monde.rivaux` et `blocVictoire.rivaux` (rencontres passés à `condenserEtat` par `condenseJoueur` — l'ancien banc conseiller, sans memo, garde le comportement historique). |
| **D3 — après rencontre** | Restent : ère, `techsConnues` (NOMBRE), forces visibles, rapport, théâtre, provocations. **SORTENT définitivement : la liste `techs` ET `tresorerieApprox`** (blocVictoire, partout). L'échange de techs ciblé (questions `techOfferte`/`techDemandee`) disparaît du prompt Jev — la liste du rival n'existe plus, l'échange ciblé était impossible à construire honnêtement (négociation T2 mécanique du bot intacte). |

**Ligne d'analyse au condensé** : `condense.opportuniteConquete` (une entrée quand une opportunité existe, même sous le seuil de déclaration) — auditable au journal, lisible par Zii.

**Amendement couvert par le critère DUR #2** (consigné ici, arbitrable par Erik) : la QUESTION `guerre` (choix LLM, contact légal D1) est aussi gate sur l'opportunité — première passe du banc Jev (avant ce gate, dossier `bancs/declaration-opportuniste-2026-11-16`, 0,308 $) a montré 5 guerres sur contact seul sans ville qualifiée ; le critère « chaque guerre = ville vue + C3/C4 » l'imposait. Le critère de la question porte désormais la VILLE (`« OUI — déclarer la guerre à X pour PRENDRE SA VILLE q,r … »`). Sans ce gate, Jev ne peut plus déclarer sur contact seul.

## 2. Tables data

`bot.json` section `declaration` : `eclairMarcheTours: 5`, `survivabiliteMin: 1.0` (+ commentaire canon). Type `BotSettingsData.declaration` ajouté (`types.ts`). `schemaVersion` 28 inchangée.

## 3. Tests (L4) — rules 1229 / server 544 / **jev-port 66** / web verts, typecheck 4/4

- `tests-jev/declaration-opportuniste.test.ts` (NOUVEAU, 14 verts) : opportunité qualifiée C1-C4 + miroir bit-à-bit ; refus si délai non écoulé ; refus si jamais rencontré ; refus si marche > 5 ; refus si survivabilité < 1,0 (réserves visibles massives) ; refus si défenseurs solides (espérance ≤ 0,5) ; déclaration domination AVEC snapshot ville ; domination SANS opportunité ⇒ null (le mode attend) ; écrasement sur la même opportunité ; plus AUCUN chemin aveugle dans les deux qualificateurs ; question guerre : absente sans opportunité / posée SUR LA VILLE avec ; condensé avant/après rencontre ({id,civ} vs ère/techsConnues/forces, jamais `techs` ni trésorerie) ; ligne d'analyse présente/absente.
- `tests-jev/jev-port.test.ts` : le test « amendement aveugle » (362) REWRITTÉ en **reproduction ZGFV42** — même fixture (rival jamais rencontré, domination mécanique active) ⇒ AUCUNE déclaration, condensé = `{id, civ}` seul, `victoire`/`monde.rivaux` gateés, zéro `tresorerie`. Fixture v6c (`rencontres: {p2: 30}` — la guerre implique la rencontre) et le test écrasement (rencontre + délai + snapshot `ville: '8,5'`) alignés.
- Tests croisés harnais ⇄ port : 66/66 verts (52 historiques + 14 nouveaux).

## 4. Bancs (L5)

**Banc bot 40×3 AVANT/APRÈS** (`devtmp/banc-decl-opp-AVANT.json` / `-APRES.json`) : **identiques** (la couche botPolicy n'emprunte pas `declarationMechanique` — non-régression totale) : chutes 0,025/0/0,075, fondations 2=2 (baseline), élims 0, victoires p1 1/0/3 (dans le bruit), tours moyens ~144-150, zéro collapse. Guerres bot déclarées consignées : 62/86/109.

**Banc Jev 10 seeds** (`bancs/declaration-opportuniste-2026-11-16-p2`, audit `sableuse/src/audit-declaration-opportuniste.mjs`) :
- **0 déclaration sans rencontre : 10/10 ✓ (critère DUR)** — en fait **0 guerre déclarée au total** : aucune opportunité C1-C4 qualifiée n'a émergé en 10 parties bot-vs-Jev (150 tours) ;
- **chaque guerre = ville vue + C3/C4 : ✓** (vacuum — 0 guerre ; le gate est prouvé par les 14 tests + la passe 1 : 5 guerres sur contact seul AVANT le gate de la question, 0 APRÈS) ;
- **fuites : 0 liste techs, 0 trésorerie** sur 1407 décisions auditées ;
- **nombre de guerres : baisse 5 → 0** (consigné, NON compensée — la doctrine est plus exigeante ; Jev passe 150 tours en coexistence faute d'opportunité qualifiée, ce qui est le comportement voté) ;
- **coût input : 7 033 071 jetons = 0,295 $** (10 parties, tarif 0,042 $/M input) — **BAISSE vs 0,308 $** (passe 1, même corpus) : D2/D3 retirent plus d'octets (listes techs, trésorerie, champs pré-rencontre) que la ligne opportunité + le critère guerre n'en ajoutent.
- ⚠ Budget mission dépassé au total : 0,308 $ (passe 1, révélée nécessaire pour fermer le trou de la question guerre) + 0,295 $ (passe 2 finale) = **0,603 $** — ~1 % au-dessus du 0,60 $, consigné.

## 5. Périmètre respecté

R-190 JAMAIS modifié (C3 réutilise `forcesProspectives`/`combatOdds` — un `try/catch` documenté retombe sur la MÊME formule R-125 avec les stats de table si l'état filtré est partiel). `finPartie` et les voies de victoire inchangées (D5). `majRencontres` inchangé. Zii non touché (la ligne lui arrive via le condensé). L'ancien pipeline banc conseiller (`adapter-jev.tourJev`, sans memo) garde son comportement historique SAUF la suppression définitive techs/trésorerie (critère #4 : plus JAMAIS).

## 6. Pièges rencontrés

- `computeVisibleTiles` recalcule la vision RÉELLE : les unités synthétiques hors rayon sont filtrées même si `player.vision` est forcé (fixture C4 : réserves placées à ≤ 2 des combattantes).
- La réponse `finPartie: 'continuer'` LÈVE le mode courant (`delete memo.finPartie`) — comportement existant, l'assertion de reproduction en tient compte.
- La fuite « techs » détectée par `JSON.stringify` inclus les champs DE Jev (`techsConnues`/`techsCompletees` de son empire) — l'assertion porte sur les ENTRÉES rivaux.

## 7. Arrêt-pour-approbation

- **Commit LOCAL, rien poussé** — feu vert Erik d'abord (§7 du handoff).
- Suites : `npm run test` turbo 3/3 (rules / server 544 / jev-port 66 / web) + `npm run typecheck` 4/4 verts.
- `git status` : propres côté suivi (les devtmp/bancs et journaux sont non trackés comme d'habitude).
- **À Erik** : rejouer Erik vs Jev — la guerre doit suivre une rencontre + une opportunité (la question guerre nomme la ville : « PRENDRE SA VILLE q,r ») ; Zii doit pouvoir dire quelle ville il vise (`condense.opportuniteConquete` / snapshot `guerreMecanique.ville`).
- 🔶 à l'arbitrage : la question guerre gate sur l'opportunité (§1, amendement critère DUR #2) — révocable en rendant le gate optionnel ; et le banc Jev 0 guerre/10 (la doctrine ferme aussi les guerres « opportunistes » de contact — attendu, mais à confirmer à l'œil).
