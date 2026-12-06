# HANDOFF-AFFICHAGE-CROISSANCE-GP — L'affichage de nourriture ignore le ×1,5 du Grand Humanitaire installé

**Mini-mission de correction (bogue d'affichage, cause fine identifiée par le pilot le 06/12 — la mission n'a plus qu'à poser le fix).** Signalement Erik en prod : panneau de ville, GP « Grand Humanitaire — +50 % croissance de la cité » installé, croissance réelle accélérée mais « NOURRITURE +2 /tour » au lieu de +3.

## 0. Préalables

- Baseline : suites vertes (web **824** / rules 1229 / server 544 / jev-port 66), `schemaVersion` 28. `git status` avant de commencer (fichiers non trackés d'Erik : jamais touchés).
- ⚠ AUDIO-2B est peut-être en arrêt local chez un autre agent (`a8cb6b4`, apps/web) — vérifier `git log`/`git status` ; si des fichiers apps/web non committés existent, NE PAS démarrer (canon une-seule-mission) et le signaler.

## 1. Le bogue et sa cause fine (déjà diagnostiquée — ne pas re-diagnostiquer)

**Moteur** (`turn.ts:4710-4711`, R-126 Settle Humanitaire) : chaque tour, la nourriture stockée reçoit `settledSurplus = foodSurplus > 0 ? Math.round(foodSurplus × settledGpMultiplier(city, 'humanitaire')) : foodSurplus` — le surplus POSITIF est multiplié (×1,5), un déficit n'est PAS amplifié, arrondi au plus proche.

**UI** : les affichages de surplus et les ETA de croissance utilisent le surplus BRUT (`yields.food`) sans le multiplicateur :
1. `apps/web/src/components/PanneauVille.svelte:99` (affiché ligne 452 « +2 /tour ») + ETA ligne 111 (`toursAvantCroissance` avec le brut) ;
2. `apps/web/src/components/CityView.svelte:88` (affiché ligne 366) + ETA ligne 100 ;
3. `apps/web/src/lib/render/bande-ville.ts:179` (`toursCroissanceBanniere` — « dans N tours » de la bannière ; vérifier aussi son appelant : le surplus passé est-il brut ?).

Conséquence : la croissance RÉELLE est accélérée mais l'UI promet moins — et les « dans N tours » sont faux en général.

## 2. Décisions tranchées (défauts du pilot — veto Erik possible)

| # | Décision |
|---|---|
| D1 | UN helper partagé dans le moteur (ex. `surplusCroissanceSettle(city, food)` dans `culture.ts`, à côté de `settledGpMultiplier`) qui reproduit EXACTEMENT la formule du moteur : `food > 0 ? Math.round(food × settledGpMultiplier(city, 'humanitaire')) : food`. L'UI ne recalcule JAMAIS la formule à côté (leçon civFlat/Monarchie). `turn.ts` est refait pour appeler CE helper (zéro changement de comportement — bit-à-bit prouvé par les suites rules existantes). |
| D2 | Les 4 sites UI passent au helper : PanneauVille (affichage + ETA), CityView (affichage + ETA), bande-ville (son appelant passe le surplus ajusté). |
| D3 | Le chiffre affiché est le surplus AJUSTÉ ; s'il diffère du brut, le tooltip/préview existant doit rester cohérent (vérifier les « pourquoi tant de tours » — s'ils décomposent case par case, la ligne « GP installé ×1,5 » doit apparaître comme mod, miroir des CombatMods — vérifier ce qui existe déjà pour les autres settled GP : Culture ×1,5 est affiché quelque part ? Même pattern). |
| D4 | Le défaut (pas de GP) reste bit-à-bit : sans GP installé, helper = identité, aucun écran ne change. |

## 3. Mission

1. **L1 moteur** : le helper (D1) + `turn.ts` refactoré pour l'utiliser + tests rules : surplus ×1,5 (GP humanitaire installé), POSITIF seulement (déficit non amplifié), arrondi au plus proche (ex. food 5 → 8 : 5×1,5 = 7,5 → 8), sans GP = identité. **Les suites rules existantes doivent rester vertes sans aucune assertion changée** (preuve bit-à-bit).
2. **L2 UI** : les 4 sites (D2) + cohérence tooltips (D3).
3. **L3 tests web** : PanneauVille/CityView affichent +3 avec GP installé et food brut 2 ; ETA recalculé avec l'ajusté (ex. 10/20, brut 2, GP installé → « dans 3 tours », pas 5) ; sans GP = inchangé.
4. **L4 vérification visuelle** : partie solo locale (UN SEUL worker 8787 + Vite 5174), ville avec GP humanitaire installé (god mode Ctrl+J→G si besoin pour l'obtenir vite) : panneau + vue ville + bannière affichent le surplus ajusté ; captures AVANT commit dans `devtmp/captures-croissance-gp/`.
5. **L5 déploiement** : suites complètes (turbo racine) → commit citant AFFICHAGE-CROISSANCE-GP + la cause → push → CI/Deploy API + prod 200.

## 4. Critères d'acceptation

1. Panneau, vue ville et bannière affichent le surplus ajusté (×1,5 avec GP, identique sans GP).
2. Les « dans N tours » utilisent le surplus ajusté.
3. Suites rules vertes sans aucune assertion changée (bit-à-bit moteur), web vertes (+ nouveaux tests), svelte-check 0.
4. `schemaVersion` 28, `git status` propre, Deploy SUCCESS via API + prod 200.
5. Rapport `REPORT-AFFICHAGE-CROISSANCE-GP.md` (court) → arrêt-pour-approbation.

## 5. Périmètre interdit

- Aucune modif de la MÉCANIQUE de croissance (formule, seuils, Zoulou/Aqueduc) — l'affichage rattrape le moteur, jamais l'inverse.
- Aucun retouche des autres GP (artiste_penseur Culture ×1,5, batisseur, savant, explorateur) SAUF vérifier leur affichage au passage : s'ils souffrent du même écart (valeur ×1,5 non reflétée), LE CONSIGNER dans le rapport sans corriger (cadrage séparé).
- Pas d'audio (2b en cours), pas d'autres chantiers.
- Fichiers non trackés d'Erik : jamais touchés.

## 6. Fin de session

Rapport court → arrêt-pour-approbation : Erik vérifie le panneau en prod, feu vert, push, CI/Deploy vérifiés.
