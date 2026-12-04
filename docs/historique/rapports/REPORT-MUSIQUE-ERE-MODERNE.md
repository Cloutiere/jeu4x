# REPORT-MUSIQUE-ERE-MODERNE — 5ᵉ thème du labo : Ère moderne « Âge des Étoiles »

**Statut : ACCEPTÉE — poussée et déployée (`a6d282e` sur origin/main, Deploy success, prod 200 ; vérifié par le pilot le 04/12 : thème `moderne` présent dans le bundle servi). Thème VALIDÉ à l'oreille par Erik, comme les quatre autres. La section 5 ci-dessous est le compte rendu de l'arrêt-pour-approbation d'origine : ses deux verdicts sont clos.**
Référence : `HANDOFF-MUSIQUE-ERE-MODERNE.md` (D1–D7), dans la continuité de `HANDOFF-LABO-MUSIQUE.md` (`0babf78`, `d6d997b`, `adf61ca`).

---

## 1. Livrables

| Volet | Fichiers | Contenu |
|---|---|---|
| **L1** Partition | `apps/web/src/lib/musique/partitions.json`<br>`apps/web/src/lib/musique/types.ts`<br>`apps/web/src/lib/musique/lecteur.ts` | Pure addition de la clé `moderne` (36 mesures, 1:26) à la fin de `partitions.json` ; les 4 thèmes existants (`menu`, `ancienne`, `medievale`, `industrielle`) sont intacts octet-à-octet. Enregistrement catalogue seul (`ThemeId` dans `types.ts`, constante `ORDRE_THEMES` en ligne 31 de `lecteur.ts`, identique à `adf61ca`) — **zéro modification de `sequenceur.ts` et zéro modification de la logique de lecture/synthèse de `lecteur.ts`**. |
| **D6** Labo UI | `apps/web/src/pages/LaboMusique.svelte` | Grille du sélecteur portée de 4 → 5 colonnes (`repeat(5, minmax(0, 1fr))`, gap `0.65rem`, padding carte `0.7rem 0.75rem`) : les 5 cartes tiennent sur une seule rangée en **1280×720** comme en **1920×1080**, sans débordement horizontal. |
| **L2** Tests | `apps/web/tests/labo-musique.test.ts` | Catalogue porté de 4 → 5 thèmes ; ajout du test de structure `ÂGE DES ÉTOILES` (4/4 à 100 BPM, 36 mesures / 86,4 s, boucle 2 cycles sans couture, 100 % nappes larges sans `arpege`, forme `A – B – A' – C (Fanfare) – Retour`, climax identifiable sur C à `A5`, percussion timbale + cymbale supérieure à l'Usine, cadence `Bm7 → Em` avec respiration finale). Aucune assertion existante affaiblie. |
| **L3** Captures | `devtmp/captures-labo-musique/` | `06-moderne-en-lecture-1280x720.png` (5 cartes sur une rangée + lecture active sur `m.2`, métronome temps `2`, chrono `0:03 / 1:26`) et `07-moderne-5-cartes-1920x1080.png` (5 cartes sur une rangée + vue large des sections A, B, A' et C). |

**Périmètre respecté** : zéro modification dans `packages/rules`, `apps/server`, `packages/shared` (`schemaVersion` toujours 28), aucune intégration jeu (tranche 2 toujours au backlog), aucun nouveau timbre, aucun asset binaire, aucune dépendance npm ajoutée, aucun fichier non tracké d'Erik touché.

---

## 2. Intention musicale et choix de composition (`moderne`)

- **Identifiant / Titre (D1–D2)** : `moderne` — **« Ère moderne — Âge des Étoiles »**.
- **Gamme / Tempo / Signature / Durée (D3, D5)** : `E mineur` (s'ouvrant vers son relatif `G majeur`) · **100 BPM** à la noire (tempo le plus élevé des 4 thèmes de jeu, borne haute du test d'intégrité) · `4/4` · **36 mesures** (**1:26** / 86,40 s).
- **Pourquoi `E mineur → G majeur` (D3 + D7 + acoustique du synthé)** :
  1. **Continuité mentale avec l'ère industrielle (D7)** : « Usine à vapeur » est en `B mineur` (2 dièses). `E mineur` (1 dièse) est son voisin immédiat sur le cycle des quintes (6 notes communes sur 7, `Bm` est diatonique dans les deux thèmes) ; le thème s'ouvre sur `Em → Bm7` avant de s'élancer dans la lumière de `Cmaj7 → D → G`.
  2. **Diversité du catalogue** : les 5 thèmes couvrent désormais 5 centres tonals/modaux distincts (`D majeur`, `D dorien`, `G mixolydien`, `B mineur`, `E mineur`).
  3. **Alignement acoustique avec le lecteur** : le timbre `timbale` de `lecteur.ts` résonne à `D3` (146,83 Hz), qui est exactement la **fondamentale** de `D` et la **quinte** de `G` — les deux piliers héroïques du climax en majeur. Les coups de `grave` prennent le relais sur `Em` et `C`/`Cmaj7` pour éviter tout frottement de seconde dans le grave.
- **Forme (`A – B – A' – C (Fanfare) – Retour`, 36 mesures)** :
  - **A (m. 1–8 — Élan)** : `flute` sur nappes larges (`Em – Bm7 – Cmaj7 – D` puis `Em – Cmaj7 – Am7 – D`). Exposition du motif principal en quinte ascendante pointée (`E4 → B4 → A4 → G4`, puis envol vers `E5`), percussions orchestrales sobres qui lancent l'élan et débouchent sur la dominante `D`.
  - **B (m. 9–16 — Horizon)** : ouverture franche en **sol majeur** (`G – D – Em7 – Cmaj7` puis `G – D – Am7 – D`). Le timbre **`pince`** prend le chant en figures célestes et lumineuses (`B4 → D5 → G5`, `A4 → D5 → F#5`) au-dessus des nappes amples — contraste aérien sans aucun ostinato mécanique.
  - **A' (m. 17–24 — Ascension)** : retour du motif à la **`flute`** transposé une quinte plus haut (`B4 → E5 → D5 → B4`), ouverture plus rapide vers `G` (`Em – C – G – D` puis `Em7 – Cmaj7 – Am7 – D`), nappes enrichies (`velAccord` jusqu'à `0,33`) et **roulement crescendo de timbales + cymbales** sur la mesure 24 (`10` frappes en accélération) qui propulse la fanfare.
  - **C (Fanfare) (m. 25–32 — Climax)** : fanfare lyrique conquérante à la **`flute`** en majeur triomphant (`G – D – Em – Cmaj7` puis `G – D – C – D`), nappes pleines (`0,34–0,35`), appels héroïques à `G5` et **point culminant sur `A5`** en mesure 30, soutenu par des frappes amples de `timbale` (`vel` jusqu'à `0,46`) et d'`aigu` (`vel` jusqu'à `0,28`).
  - **Retour (m. 33–36)** : résolution rompue symphonique `D → Em7` puis descente apaisée (`Em7 – C – Am7 – Bm7`), allègement progressif des nappes et des percussions, respiration finale d'un temps (`R`) sur `Bm7` qui ramène sans accroc ni clic sur `Em` (m. 1).

---

## 3. Ce qui le distingue de « Usine à vapeur » (`industrielle`)

| Critère | `industrielle` — Usine à vapeur | `moderne` — Âge des Étoiles |
|---|---|---|
| **Intention** | Pouls régulier de locomotive, sombre mais stable | Rayonnement conquérant, élan vers le ciel |
| **Tonalité / couleur** | `B mineur` naturel (reste sombre, brève levée relative) | `E mineur` qui s'ouvre largement vers `G majeur` lumineux |
| **Tempo / durée** | `92 BPM` · 32 mesures (`1:23`) | **`100 BPM`** (plus rapide) · 36 mesures (`1:26`) |
| **Accompagnement** | 100 % `arpege` (ostinato mécanique de 8 croches/mesure) | **100 % `nappe`** en accords larges (triades + `maj7` / `m7`), **zéro `arpege`** |
| **Mélodie** | Longues notes posées à la flûte + passage de luth | Motif ascendant pointé, section B aérienne au `pince`, **fanfare lyrique culminant à `A5`** sur C |
| **Percussion** | `grave` mécanique sur chaque temps (`[0, 1, 2, 3]`), **0 `timbale`**, `aigu` très discret (`0,07–0,10`) | **Timbales orchestrales** (`timbale` jusqu'à `0,46` + crescendo m. 24) et **cymbales (`aigu`) présentes** (`0,14–0,28`), sans battement mécanique |

---

## 4. Vérifications

- **Tests web (`pnpm --filter @game/web test`)** : **69 fichiers / 810 tests verts** (`labo-musique.test.ts` : 16 tests ; `pas-global-html-body.test.ts` : vert).
- **Typecheck (`pnpm --filter @game/web typecheck` / `svelte-check`)** : **0 erreur** (0 warning dans les fichiers musique / `LaboMusique.svelte`).
- **Build (`pnpm --filter @game/web build`)** : **vert**.
- **Intégrité des 4 thèmes existants** : `menu`, `ancienne`, `medievale` et `industrielle` contrôlés identiques à `HEAD` octet-à-octet.
- **Vérification navigateur & captures** :
  - **1280×720** (`devtmp/captures-labo-musique/06-moderne-en-lecture-1280x720.png`) : 5 cartes sur une rangée (`236×201 px`, `scrollWidth = clientWidth = 1265`, zéro débordement), pastille `EN LECTURE`, mesure `m.2` surlignée, métronome temps `2`, chrono `0:03 / 1:26`.
  - **1920×1080** (`devtmp/captures-labo-musique/07-moderne-5-cartes-1920x1080.png`) : 5 cartes sur une rangée (`364×144 px`, `scrollWidth = clientWidth = 1905`, zéro débordement), vue complète des sections A, B, A' et C (Fanfare).
  - **Lecture en direct** : vérifiée de `0:00` jusqu'à `1:06 / 1:26` (`Mesure 28 / 36 · Section C (Fanfare)`), arrêt propre sans erreur.

---

## 5. Arrêt-pour-approbation à l'oreille

Le labo est prêt pour écoute locale immédiate sur **[http://localhost:5174/#/labo-musique](http://localhost:5174/#/labo-musique)** (recharger l'onglet si le labo était déjà ouvert).

**Rappel — deux verdicts à l'oreille restent ouverts (rien n'est poussé) :**
1. **`industrielle` — « Usine à vapeur »** (`adf61ca`) : verdict à l'oreille en attente.
2. **`moderne` — « Âge des Étoiles »** (ce commit local) : verdict à l'oreille en attente (élan conquérant, équilibre nappes / fanfare flûte / passage `pince`, présence timbales-cymbales, tempo 100 BPM, boucle).

En attente de ton feu vert (ou d'ajustements par thème) avant tout push.
