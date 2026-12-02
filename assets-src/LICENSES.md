# LICENSES.md

Tous les fichiers de `exports/` sont générés **procéduralement** par
`tools/generate.py` (dessin vectoriel Pillow, antialiasing supersampling x4).
Aucune ressource tierce, aucune police, aucun texte incorporé.

| Fichiers | Source | Licence |
|---|---|---|
| 1 tuiles `tile_*.png` | Généré par tools/generate.py | Licence projet |
| 65 entités `unite_*`/`ville_*` (+ `_accent`) | Généré par tools/generate.py | Licence projet |
| 11 icônes `icone_*.png` | Généré par tools/generate.py | Licence projet |
| 23 ressources `res_*.png` (Phase 7c, R-91) | Généré par tools/generate.py | Licence projet |
| 3 dirigeants `dirigeant_*.png` (grand format, sans accent) | Généré par tools/generate.py | Licence projet |

Annexe palette : voir `palette.txt` (hex figés).

Régénérer après modification : `python tools/generate.py`.
Dernière génération : 2026-09-22

<!--
  LABO-MUSIQUE (D1, D2, D7 — tranche 1 du chapitre audio, canon Erik 02/12) —
  Mention préparée pour la soumission Steam (à finaliser lors de l'intégration tranche 2) :
  - Partitions : `apps/web/src/lib/musique/partitions.json` — compositions originales
    assistées par code (données musicales éditables : notes, accords, tempo, timbres).
  - Synthèse : Web Audio API native (`apps/web/src/lib/musique/lecteur.ts`), zéro asset
    audio binaire externe, zéro SoundFont tiers, aucun modèle audio génératif (type Suno).
  - Licence : Licence projet (aucune ressource tierce).
-->

