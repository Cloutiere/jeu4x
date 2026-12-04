# REPORT-LABO-MUSIQUE — Labo de composition par code (tranche 1 du chapitre audio)

**Statut : ACCEPTÉE — poussée et déployée (`0babf78` → `adf61ca`, origin/main `a6d282e`, Deploy success, prod 200 ; vérifié par le pilot le 04/12). Les 5 thèmes du catalogue sont VALIDÉS à l'oreille par Erik, dont `industrielle` (« Usine à vapeur »). La section 5 ci-dessous est le compte rendu de l'arrêt-pour-approbation d'origine : ses questions sont closes.**

Référence : `HANDOFF-LABO-MUSIQUE.md` (D1–D7, canon Erik 02/12).

---

## 1. Livrables

| Volet | Fichiers | Contenu |
|---|---|---|
| **L1** Moteur de lecture | `apps/web/src/lib/musique/types.ts`<br>`apps/web/src/lib/musique/sequenceur.ts`<br>`apps/web/src/lib/musique/lecteur.ts` | Séquenceur **100 % pur** (fréquences, gammes/modes, voicing d'accord ouvert, timeline, fenêtrage de boucle sans couture, bornage de gain, validation de partition, signature rythmique `signatureDe`) + façade Web Audio native mince (scheduler look-ahead 45 ms / fenêtre 220 ms, réverbe stéréo par convolution générée déterministiquement en mémoire, compresseur doux, 4 timbres : `nappe`, `pince`, `flute`, `percussion`, gestion explicite de l'autoplay policy). |
| **L2** Partitions | `apps/web/src/lib/musique/partitions.json` | 4 thèmes complets (`menu`, `ancienne`, `medievale`, `industrielle`), 1:15 à 1:23 chacun, éditables sans code. |
| **L3** Labo UI | `apps/web/src/pages/LaboMusique.svelte`<br>`apps/web/src/App.svelte` | Route client pur `#/labo-musique` (indépendante de la session), style or-sur-sombre scopé sur `main.labo-musique` (zéro règle globale `html`/`body`), bandeau « Cliquer pour activer le son », sélecteur des 4 thèmes (une rangée en largeur normale, 2 colonnes à mi-largeur, 1 en étroit), transport Play/Stop/Boucle, Volume musique, Tempo `×0,75 / ×1 / ×1,25`, métronome visuel, grille des mesures avec surlignage temps réel + bascule « Voir JSON ». |
| **L4** Tests | `apps/web/tests/labo-musique.test.ts` | 14 tests : séquencement pur (fréquences/accords, durées cumulées, boucle sans gap ni chevauchement sur 2 cycles, multiplicateurs de tempo, bornage de gain), intégrité `partitions.json` (4 thèmes, champs requis, 100 % pitches/accords dans la gamme déclarée, tempo 70–100 à la noire, durée 60–90 s), structure de l'Estampie (6/8, 36 mesures, bourdon uniquement, peau aux temps 1 et 4), structure de l'Usine à vapeur (4/4, 32 mesures, ostinato de 8 notes pincées par mesure, peau sur chaque temps sauf la respiration finale), isolation client pur, compilation Svelte et câblage `#/labo-musique`. |
| **L5** Captures | `devtmp/captures-labo-musique/` | `01-menu-initial.png` (bandeau autoplay + Menu), `02-ancienne-en-lecture.png` (audio actif + mesure surlignée + métronome), `03-medievale-tempo125.png` (première médiévale, refusée — trace du tempo ×1,25), `04-medievale-estampie.png` (Estampie sélectionnée : 6/8, 36 mesures, métronome 6 temps), `05-industrielle-usine.png` (4 cartes, Usine sélectionnée : 4/4, 32 mesures) — viewport 1280×720. |
| **D7** Licence | `assets-src/LICENSES.md` | Mention préparée en commentaire pour la soumission Steam (partitions originales assistées par code, synthèse Web Audio pure, zéro asset externe, aucun modèle audio génératif). |

**Périmètre respecté** : zéro modification moteur (`packages/rules`), serveur (`apps/server`), protocole (`packages/shared`), `schemaVersion` inchangée (28), zéro intégration GameView/Lobby, zéro dépendance npm ajoutée, zéro asset audio binaire, coût Jev nul.

---

## 2. Structure des partitions (`partitions.json`)

Conforme à D4, lisible et éditable sans code :

```json
{
  "<themeId>": {
    "titre": "...",
    "intention": "...",
    "tempo": 76,
    "gamme": "D majeur",
    "tempsParMesure": 4,
    "gainTheme": 0.9,
    "mesures": [
      {
        "section": "A",
        "accord": "D",
        "timbre": "flute",
        "accompagnement": "nappe",
        "velAccord": 0.28,
        "motif": [
          { "pitch": "D4", "duree": 1.5, "vel": 0.62 },
          { "pitch": "F#4", "duree": 0.5, "vel": 0.56 },
          { "pitch": "A4", "duree": 2, "vel": 0.7 }
        ],
        "percussion": [
          { "temps": 0, "duree": 1.2, "vel": 0.22, "coup": "timbale" }
        ]
      }
    ]
  }
}
```

- `"pitch": "R"` encode un silence pour les respirations de phrasé.
- `accompagnement` : `"nappe"` (voicing ouvert fond./quinte/tierce+octave), `"bourdon"` (tonique + quinte tenues, couleur modale), `"arpege"` (8 notes pincées par mesure de 4/4, une par croche) ou `"silence"`.
- `denominateur` (optionnel, `4` par défaut) : unité des temps. À `8`, la signature s'affiche `n/8` et `tempo` est celui de la croche.
- Contraintes du moteur : une seule ligne mélodique par mesure (un timbre par mesure), un mode d'accompagnement par mesure, percussions libres.
- Tous les pitches (motifs **et** accords) sont vérifiés automatiquement dans la gamme déclarée par `validerPartition` / `pitchesHorsGamme`.
- Les phrases sont recopiées en clair dans le JSON (aucun générateur versionné). Retouches à reporter : thème du luth de l'Estampie → m. 1–7, 9–15 et 33–34 ; refrain → m. 17–23 et 25–31 ; thème à la flûte de l'Usine → m. 1–4, 17–20 et 25–28.

---

## 3. Choix de composition par thème (pour calibrage / veto à l'oreille)

### 1) `menu` — *Menu — Aube d'Empire* — validé à l'oreille le 03/12
- **Gamme / Tempo / Signature / Durée** : `D majeur` · `76 BPM` · `4/4` · 24 mesures (**1:15** / 75,79 s).
- **Intention** : Accueillant, majestueux et lumineux ; respiration ample qui installe le jeu dès l'écran-titre sans fatiguer en boucle.
- **Forme (A – B – A')** :
  - **A (m. 1–8)** : Exposition noble en `flute` sur `D → A → Bm → F#m → G → D → Em → A` (nappes chaudes, puis arpèges sur m. 5–6, demi-cadence sur `A`).
  - **B (m. 9–16)** : Développement plus brillant passant au `pince` (harpe) puis retour `flute` jusqu'à `D5`, ponctué de timbales douces sur `G → A → Bm → A → G → D → Em → A`.
  - **A' (m. 17–24)** : Reprise élargie (`D → A → Bm → G → D → Em → A → D`), cadence apaisée sur `D4` tenue avec arpège doux et respiration d'un temps pour un raccord sans couture vers m. 1 (`D`).

### 2) `ancienne` — *Ère ancienne — Sables de l'Origine* — validée à l'oreille le 03/12
- **Gamme / Tempo / Signature / Durée** : `D dorien` · `88 BPM` · `4/4` · 28 mesures (**1:16** / 76,36 s).
- **Intention** : Couleur modale antique (la sixte majeure `B` du dorien sur l'accord de `G`), lyre pincée, bourdon en quinte ouverte et tambour sur cadre doux (frappes grave/aigu).
- **Forme (Intro – A – B – A')** :
  - **Intro (m. 1–4)** : Bourdon modal `D5 → C → Dm → C`, motif de lyre (`pince`) posant la couleur dorienne (`B4` en m. 3) avec pulsation de tambour sur cadre.
  - **A (m. 5–12)** : Thème principal de lyre `Dm → C → G → Dm → F → C → Em → Dm`, alternant bourdon et nappes légères.
  - **B (m. 13–20)** : Épisode chantant « caravane » à la `flute` (roseau doux) sur `F → G → Am → C → G → F → Em → Am`, percussions allégées.
  - **A' (m. 21–28)** : Retour varié de la lyre (`Dm → C → G → F → Dm → C → Em → Dm`), décélération douce en m. 27–28 se fondant dans le bourdon `D5` de m. 1.

### 3) `medievale` — *Ère médiévale — Estampie de la Cour* (rév. 2 du 03/12 — validée à l'oreille le 03/12)
La première version (« Chroniques de Pierre », La mineur 3/4 en nappes) a été refusée à l'oreille ; Erik a choisi l'option A « Estampie, danse de cour » parmi trois propositions.

- **Gamme / Tempo / Signature / Durée** : `G mixolydien` (couleur cornemuse) · croche `168 BPM` (noire ≈ 84) · `6/8` · 36 mesures (**1:17** / 77,14 s).
- **Intention** : danse de cour festive. Assise = bourdon tonique + quinte tenu (aucun accord complet, aucune nappe d'arpège) ; luth pincé qui tourne, refrain de flûte, tambourin (peau sur les temps 1 et 4, cymbalettes sur chaque croche, levée plus dense en fin de phrase).
- **Forme ouvert / clos** (chaque strain joué deux fois, comme les puncta de l'estampie) :
  - **Danse (ouverte), m. 1–8** : luth sur `G – F – C – G` ×2, demi-cadence descendante `D – C – B – A` en m. 4, finale ouverte sur `D` avec la figure médiévale « la sol fa sol ».
  - **Danse (close), m. 9–16** : même strain, finale close sur `G` tenu.
  - **Refrain (ouvert), m. 17–24** : flûte sur `Em – Dm – C – G` ×2, climax `E5` en m. 19, finale ouverte descendant `D – C – B – A` vers la reprise.
  - **Refrain (clos), m. 25–32** : même strain, finale close `D – B – G – B` qui rend la main au luth.
  - **Retour, m. 33–36** : thème du luth puis cadence descendue `D – B – G – D` ; le bourdon `G + D` est le même de part et d'autre du raccord, la boucle repart sur la mesure 1 sans couture.
- **Écart assumé par rapport à la proposition** : la croche y était annoncée à 96 BPM sur 20 mesures. À 96, la pulsation tombait toutes les 1,9 s (lente berceuse, contraire au caractère dansant décrit) → croche à 168, 36 mesures pour conserver ~1:15. La noire équivalente (84) reste dans la fourchette 70–100 du handoff. Réglage possible au labo : `×0,75` (croche 126, 1:43) ou `×1,25` (croche 210, 1:02).

### 4) `industrielle` — *Ère industrielle — Usine à vapeur* (rév. 3 du 03/12 — verdict à l'oreille en attente)
Première musique d'ère ajoutée au catalogue. Le jeu compte quatre ères — ancienne, médiévale, industrielle, moderne (passages à 5, 14 et 24 technologies) — ; Erik a choisi l'option A « Usine à vapeur » parmi trois propositions (les deux autres : valse de salon, hymne symphonique).

- **Gamme / Tempo / Signature / Durée** : `B mineur` naturel · `92 BPM` · `4/4` · 32 mesures (**1:23** / 83,48 s).
- **Intention** : le pouls régulier d'une locomotive, sombre sans être anxiogène. Assise = ostinato mécanique en croches (accords brisés pincés, 8 notes par mesure, sans interruption) et peau sourde sur chaque temps (fort sur 1, appuyé sur 3) ; cymbalettes en contretemps. Conçue pour tourner longtemps en jeu : la mélodie tient en longues notes.
- **Forme (thème – levée – sommet – reprise – respiration)** :
  - **Thème, m. 1–8** : flûte en longues notes sur `Bm – G – A – Bm` ×2, finale ouverte sur `F#4` tenu. Peau seule sur les quatre premières mesures, cymbalettes ensuite.
  - **Levée, m. 9–16** : luth plus rythmé (croches) vers le relatif majeur, `D – Em – F#m – Bm` ×2.
  - **Sommet, m. 17–24** : retour du thème à la flûte, seconde moitié plus haut jusqu'à `F#5` (m. 21), pouls renforcé.
  - **Reprise, m. 25–28** : les quatre mesures d'ouverture, pouls allégé.
  - **Respiration, m. 29–32** : plus de peau, ostinato et flûte seuls sur `Em – F#m – G – A` ; la boucle revient par la dominante (`A`) vers la tonique (`Bm`) de la mesure 1, et le pouls reprend.
- **Timbres optionnels non codés** (annoncés dans la proposition) : enclume et sifflet de vapeur, à ajouter si l'oreille les réclame (de l'ordre de 40 lignes chacun dans `lecteur.ts`, toujours en synthèse pure).
- **Catalogue** : nouvel identifiant `industrielle` (`ThemeId`, `ORDRE_THEMES`), sélecteur à 4 cartes, test « exactement 3 thèmes » remplacé par la liste à 4.

---

## 4. Vérifications

- **Tests web (`pnpm --filter @game/web test`)** : **69 fichiers / 808 tests verts** (14 tests `labo-musique.test.ts` ; `pas-global-html-body.test.ts` vert).
- **Typecheck (`pnpm --filter @game/web typecheck` / `svelte-check`)** : **0 erreur** (0 warning dans les fichiers ajoutés).
- **Build (`pnpm --filter @game/web build`)** : **vert** (7,73 s).
- **Thèmes validés intacts** : la rév. 3 est une pure addition à la fin de `partitions.json` ; `menu`, `ancienne` et `medievale` sont identiques à l'octet près (contrôlé par script).
- **Vérification navigateur + captures (1280×720)** :
  - `devtmp/captures-labo-musique/01-menu-initial.png` — état initial (bandeau autoplay visible, Menu sélectionné, transport et grille de mesures).
  - `devtmp/captures-labo-musique/02-ancienne-en-lecture.png` — audio déverrouillé après clic, lecture active sur Ère ancienne, métronome 4 temps actif, mesure surlignée en or.
  - `devtmp/captures-labo-musique/03-medievale-tempo125.png` — première médiévale (refusée) en 3/4, tempo `×1,25` (103 BPM), métronome 3 temps.
  - `devtmp/captures-labo-musique/04-medievale-estampie.png` — Estampie sélectionnée : carte « G mixolydien · 168 BPM (croche) · 6/8 · 36 mes. », tempo « 168 BPM, croche », métronome 6 temps, grille des 36 mesures.
  - `devtmp/captures-labo-musique/05-industrielle-usine.png` — 4 cartes sur une rangée, Usine sélectionnée : « B mineur · 92 BPM · 4/4 · 32 mes. · 1:23 », grille des 32 mesures.
- **Lectures en direct dans le navigateur** : Estampie allée de `0:01` à `0:33` (mesure 16, soit 2,14 s par mesure) ; Usine à vapeur à `0:01` en mesure 1 et à `0:05` en mesure 2 (2,6 s par mesure), arrêt propre.

---

## 5. Arrêt-pour-approbation à l'oreille

Le labo est prêt pour écoute locale immédiate sur **[http://localhost:5174/#/labo-musique](http://localhost:5174/#/labo-musique)** (recharger la page si Vite était déjà ouvert).

Points soumis au verdict d'Erik :
1. **`menu`**, **`ancienne`**, **`medievale`** : validés le 03/12, inchangés.
2. **`industrielle` — Usine à vapeur** : verdict à l'oreille (pouls de machine, ostinato, flûte en longues notes, levée au luth, tempo) ? Ajouter l'enclume et le sifflet de vapeur ?
3. **Feu vert push** (ou nouvelle itération de composition avant push) ?
