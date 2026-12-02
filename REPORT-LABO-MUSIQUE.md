# REPORT-LABO-MUSIQUE — Labo de composition par code (tranche 1 du chapitre audio)

**Statut : LIVRÉ EN LOCAL — ARRÊT-POUR-APPROBATION À L'OREILLE (rien poussé sans feu vert d'Erik).**

Référence : `HANDOFF-LABO-MUSIQUE.md` (D1–D7, canon Erik 02/12).

---

## 1. Livrables

| Volet | Fichiers | Contenu |
|---|---|---|
| **L1** Moteur de lecture | `apps/web/src/lib/musique/types.ts`<br>`apps/web/src/lib/musique/sequenceur.ts`<br>`apps/web/src/lib/musique/lecteur.ts` | Séquenceur **100 % pur** (fréquences, gammes/modes, voicing d'accords ouvert, timeline, fenêtrage de boucle sans couture, bornage de gain, validation de partition) + façade Web Audio native mince (scheduler look-ahead 45 ms / fenêtre 220 ms, réverbe stéréo par convolution générée déterministiquement en mémoire, compresseur doux, 4 timbres : `nappe`, `pince`, `flute`, `percussion`, gestion explicite de l'autoplay policy). |
| **L2** Partitions | `apps/web/src/lib/musique/partitions.json` | 3 thèmes complets (`menu`, `ancienne`, `medievale`), 60–90 s chacun, éditables sans code. |
| **L3** Labo UI | `apps/web/src/pages/LaboMusique.svelte`<br>`apps/web/src/App.svelte` | Route client pur `#/labo-musique` (indépendante de la session), style or-sur-sombre scopé sur `main.labo-musique` (zéro règle globale `html`/`body`), bandeau « Cliquer pour activer le son », sélecteur des 3 thèmes, transport Play/Stop/Boucle, Volume musique, Tempo `×0,75 / ×1 / ×1,25`, métronome visuel, grille des mesures avec surlignage temps réel + bascule « Voir JSON ». |
| **L4** Tests | `apps/web/tests/labo-musique.test.ts` | 11 tests : séquencement pur (fréquences/accords, durées cumulées, boucle sans gap ni chevauchement sur 2 cycles, multiplicateurs de tempo, bornage de gain), intégrité `partitions.json` (3 thèmes, champs requis, 100 % pitches/accords dans la gamme déclarée, tempo 70–100, durée 60–90 s), isolation client pur, compilation Svelte et câblage `#/labo-musique`. |
| **L5** Captures | `devtmp/captures-labo-musique/` | `01-menu-initial.png` (bandeau autoplay + Menu), `02-ancienne-en-lecture.png` (audio actif + mesure surlignée + métronome), `03-medievale-tempo125.png` (signature 3/4 + tempo `×1,25` → 103 BPM) — viewport 1280×720. |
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
- `accompagnement` : `"nappe"` (voicing ouvert fond./quinte/tierce+octave), `"bourdon"` (quinte ouverte tenue, couleur modale), `"arpege"` (égrené au timbre pincé) ou `"silence"`.
- Tous les pitches (motifs **et** accords) sont vérifiés automatiquement dans la gamme déclarée par `validerPartition` / `pitchesHorsGamme`.

---

## 3. Choix de composition par thème (pour calibrage / veto à l'oreille)

### 1) `menu` — *Menu — Aube d'Empire*
- **Gamme / Tempo / Signature / Durée** : `D majeur` · `76 BPM` · `4/4` · 24 mesures (**1:15** / 75,79 s).
- **Intention** : Accueillant, majestueux et lumineux ; respiration ample qui installe le jeu dès l'écran-titre sans fatiguer en boucle.
- **Forme (A – B – A')** :
  - **A (m. 1–8)** : Exposition noble en `flute` sur `D → A → Bm → F#m → G → D → Em → A` (nappes chaudes, puis arpèges sur m. 5–6, demi-cadence sur `A`).
  - **B (m. 9–16)** : Développement plus brillant passant au `pince` (harpe) puis retour `flute` jusqu'à `D5`, ponctué de timbales douces sur `G → A → Bm → A → G → D → Em → A`.
  - **A' (m. 17–24)** : Reprise élargie (`D → A → Bm → G → D → Em → A → D`), cadence apaisée sur `D4` tenue avec arpège doux et respiration d'un temps pour un raccord sans couture vers m. 1 (`D`).

### 2) `ancienne` — *Ère ancienne — Sables de l'Origine*
- **Gamme / Tempo / Signature / Durée** : `D dorien` · `88 BPM` · `4/4` · 28 mesures (**1:16** / 76,36 s).
- **Intention** : Couleur modale antique (la sixte majeure `B` du dorien sur l'accord de `G`), lyre pincée, bourdon en quinte ouverte et tambour sur cadre doux (frappes grave/aigu).
- **Forme (Intro – A – B – A')** :
  - **Intro (m. 1–4)** : Bourdon modal `D5 → C → Dm → C`, motif de lyre (`pince`) posant la couleur dorienne (`B4` en m. 3) avec pulsation de tambour sur cadre.
  - **A (m. 5–12)** : Thème principal de lyre `Dm → C → G → Dm → F → C → Em → Dm`, alternant bourdon et nappes légères.
  - **B (m. 13–20)** : Épisode chantant « caravane » à la `flute` (roseau doux) sur `F → G → Am → C → G → F → Em → Am`, percussions allégées.
  - **A' (m. 21–28)** : Retour varié de la lyre (`Dm → C → G → F → Dm → C → Em → Dm`), décélération douce en m. 27–28 se fondant dans le bourdon `D5` de m. 1.

### 3) `medievale` — *Ère médiévale — Chroniques de Pierre*
- **Gamme / Tempo / Signature / Durée** : `A mineur` (éolien naturel) · `82 BPM` · `3/4` (ternaire médiéval) · 32 mesures (**1:10** / 70,24 s).
- **Intention** : Solennel et diatonique sans sensible artificielle, nappes chorales/orgue doux, luth/harpe en arpèges de cour et mesure ternaire immédiatement distincte des deux autres thèmes.
- **Forme (A – A' – B – A'')** :
  - **A (m. 1–8)** : Nappes amples et motif conjoint au `pince` sur `Am → G → F → Em → Dm → Am → G → Am`.
  - **A' (m. 9–16)** : Arpèges de luth + mélodie chantante à la `flute` jusqu'à `E5` sur `Am → C → G → Dm → F → C → G → Em`.
  - **B (m. 17–24)** : Contraste lumineux dans le relatif majeur `C → G → F → C → Dm → Am → G → Em` avec timbale discrète.
  - **A'' (m. 25–32)** : Retour solennel `Am → F → C → G → Dm → Em → G → Am` concluant par une cadence modale `G → Am` qui boucle sans rupture vers m. 1 (`Am`).

---

## 4. Vérifications

- **Tests web (`pnpm --filter @game/web test`)** : **69 fichiers / 805 tests verts** (+11 tests `labo-musique.test.ts` ; `pas-global-html-body.test.ts` vert).
- **Typecheck (`pnpm --filter @game/web typecheck` / `svelte-check`)** : **0 erreur** (0 warning dans les fichiers ajoutés).
- **Build (`pnpm --filter @game/web build`)** : **vert** (8,23 s).
- **Vérification navigateur + captures (1280×720)** :
  - `devtmp/captures-labo-musique/01-menu-initial.png` — état initial (bandeau autoplay visible, Menu sélectionné, transport et grille de mesures).
  - `devtmp/captures-labo-musique/02-ancienne-en-lecture.png` — audio déverrouillé après clic, lecture active sur Ère ancienne, métronome 4 temps actif, mesure surlignée en or.
  - `devtmp/captures-labo-musique/03-medievale-tempo125.png` — Ère médiévale en 3/4, tempo `×1,25` (103 BPM, durée 0:56), métronome 3 temps.

---

## 5. Arrêt-pour-approbation à l'oreille

Le labo est prêt pour écoute locale immédiate sur **[http://localhost:5174/#/labo-musique](http://localhost:5174/#/labo-musique)** (recharger la page si Vite était déjà ouvert).

Points soumis au verdict d'Erik :
1. **Menu (`menu`)** : verdict à l'oreille (garder / ajuster tempo, timbre, harmonie ou mélodie) ?
2. **Ère ancienne (`ancienne`)** : verdict à l'oreille (lyre, bourdon, percussions) ?
3. **Ère médiévale (`medievale`)** : verdict à l'oreille (nappes, 3/4, flûte/luth) ?
4. **Feu vert push** (ou itération de composition par thème avant push) ?
