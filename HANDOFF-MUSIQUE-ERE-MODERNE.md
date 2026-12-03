# HANDOFF-MUSIQUE-ERE-MODERNE — 5ᵉ thème du labo : l'ère moderne (dernière ère du jeu)

**Mini-mission de composition (tranche 1 du chapitre audio, suite du LABO-MUSIQUE).** Le labo et ses 4 timbres existent déjà ; il s'agit UNIQUEMENT d'ajouter UN thème en données, au même format que les quatre autres. Zéro nouveau code de lecture attendu.

**Canon une-seule-mission** : cette mission s'exécute dans la suite du LABO-MUSIQUE (même agent si possible — il a les partitions en tête). Ne pas la confondre avec la tranche 2 (intégration au jeu, musique par ère en partie, SFX) : BACKLOG, ne pas commencer.

## 0. Préalables

- Docs : `HANDOFF-LABO-MUSIQUE.md` (D1-D7, toujours en vigueur — composition par code, zéro asset binaire, zéro modèle audio génératif), `REPORT-LABO-MUSIQUE.md` (racine — structure des partitions, intentions des 4 thèmes).
- Code : `apps/web/src/lib/musique/` (`types.ts`, `sequenceur.ts`, `lecteur.ts`, `partitions.json`), `apps/web/src/pages/LaboMusique.svelte`, tests `apps/web/tests/labo-musique.test.ts`.
- Baseline : commits LOCAUX `0babf78` + `d6d997b` + `adf61ca` (NON poussés — Erik est à distance, le push se fera à son retour ; travailler par-dessus). Suites web vertes. `git status` avant de commencer ; fichiers non trackés d'Erik jamais touchés.
- **Ne rien pousser** : committer en LOCAL, arrêt-pour-approbation. Erik donnera le feu vert et poussera les deux chantiers ensemble.

## 1. Contexte (en 60 secondes)

Le jeu a quatre ères (`TechEra` : `ancienne`, `medievale`, `industrielle`, `moderne`). Le labo musique porte 4 thèmes : Menu (validé), Ère ancienne (validé), Ère médiévale « Estampie de la Cour » (validé), Ère industrielle « Usine à vapeur » (verdict en attente). Il manque **l'ère moderne** — la dernière du jeu, celle de l'électricité, de l'aviation, du nucléaire et de la course à l'espace.

## 2. Décisions tranchées (défauts du pilot — veto Erik possible)

| # | Décision | Valeur |
|---|---|---|
| D1 | Id du thème | `moderne` (clé de `partitions.json`, miroir de `TechEra`) |
| D2 | Titre | **« Ère moderne — Âge des Étoiles »** |
| D3 | Intention musicale | **Rayonnement conquérant** : la modernité comme élan, pas comme froideur. Mineur qui s'ouvre (ex. La mineur → passages majeurs), tempo le plus élevé des 4 thèmes de jeu (proposition **100** à la noire — borne haute du test d'intégrité actuel), nappes amples en accords larges, flûte en fanfare lyrique par-dessus, percussion timbale-cymbale plus présente que dans « Usine à vapeur ». L'ostinato mécanique de l'ère industrielle ne doit PAS revenir : c'est l'ère où la machine s'efface devant l'ambition |
| D4 | Timbres | Les 4 existants UNIQUEMENT (`nappe`, `pince`, `flute`, `percussion`) — aucun nouveau timbre, aucune synthèse ajoutée en L1 |
| D5 | Longueur / forme | 60-90 s en boucle sans couture, 28-36 mesures, structure A-B-A'-C avec le climax (fanfare) sur C puis retour propre au début — même exigence de « pièce » que les autres thèmes |
| D6 | Place au labo | 5ᵉ carte dans le sélecteur (la grille passe à 5 — vérifier le rendu 1280×720 ET 1920×1080, la rangée ne doit pas déborder) |
| D7 | Continuité avec l'ère industrielle | Fin de transition mentale : « Usine à vapeur » en si mineur → l'ère moderne peut démarrer par une couleur voisine avant de s'ouvrir (suggestion, pas obligation — l'oreille d'Erik tranche) |

## 3. Mission

1. **L1 partition** : ajouter `moderne` à `partitions.json` au format existant (champs `titre`, `intention`, `tempo`, `gamme`, `tempsParMesure`, `gainTheme`, `mesures[]` avec `accord`, `timbre`, `motif`, accompagnement, percussion). **Composition soignée** : progression cohérente, motif repris et varié, climax identifiable, cadence finale qui boucle sans accroc. 100 % des notes dans la gamme déclarée (le test d'intégrité le vérifie).
2. **L2 tests** (`labo-musique.test.ts`) : porter les comptages de 4 → 5 thèmes ; ajouter un test de structure du thème moderne (tempo, signature, nombre de mesures, présence d'un climax — mêmes assertions de forme que l'Estampie et l'Usine). Aucune assertion existante affaiblie.
3. **L3 vérification** : suite web complète verte + svelte-check 0 ; test anti-`:global(html/body)` toujours vert. Captures AVANT commit dans `devtmp/captures-labo-musique/` : sélecteur à 5 cartes (1280×720 et 1920×1080) + thème moderne en lecture (mesures, métronome).
4. **L4 commit LOCAL** (message citant MUSIQUE-ERE-MODERNE + D1-D7) — PAS de push.

## 4. Critères d'acceptation

1. `partitions.json` contient 5 thèmes ; le thème `moderne` passe la validation du séquenceur et le test d'intégrité (gamme, tempo, durée 60-90 s).
2. Boucle sans couture (test de cycle : ni gap ni chevauchement), gain borné.
3. Suite web verte, svelte-check 0, zéro modif de `sequenceur.ts`/`lecteur.ts` **sauf nécessité prouvée** (le cas échéant : arrêt-pour-approbation avant de toucher au lecteur).
4. Zéro modif moteur/serveur/protocole, `schemaVersion` 28, zéro asset binaire.
5. Captures 5 cartes dans `devtmp/captures-labo-musique/`.
6. Commit LOCAL, `git status` propre sur les fichiers suivis ; rapport `REPORT-MUSIQUE-ERE-MODERNE.md` (racine) : intention musicale, structure, ce qui le distingue de « Usine à vapeur ».

## 5. Périmètre interdit

- Aucun nouveau timbre, aucun SoundFont, aucun fichier audio, aucune dépendance npm.
- Aucune intégration au jeu (GameView, lobby, événements → sons) : tranche 2, backlog.
- Ne pas retoucher les 4 thèmes existants (validés ou en attente de verdict) — « Usine à vapeur » reste tel quel jusqu'au verdict d'Erik.
- Aucune modif de `packages/rules`, `apps/server`, `packages/shared` ; fichiers non trackés d'Erik jamais touchés.
- **Aucun push.**

## 6. Fin de session

Rapport `REPORT-MUSIQUE-ERE-MODERNE.md` → **arrêt-pour-approbation à l'OREILLE** : Erik écoute le thème au labo (local ou en ligne après son push), valide ou demande une révision. Rappeler dans le rapport que deux verdicts restent ouverts : « Usine à vapeur » et celui-ci.
