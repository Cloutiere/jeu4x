# HANDOFF-AUDIO-2A — Socle audio en jeu : musique au menu/lobby + réglages volume (tranche 2a)

**Mission d'implémentation — découpage audio VALIDÉ par Erik le 04/12 (2a = socle, 2b = musique par ère en partie, 2c = SFX ; sérialisées, canon une-seule-mission).** Cette tranche ne fait QU'ACTIVER le déjà-composé : zéro nouvelle composition, zéro timbre nouveau, zéro moteur/serveur.

## 0. Préalables

- Docs à lire : `docs/historique/handoffs/HANDOFF-LABO-MUSIQUE.md` (D1-D7 — composition par code, toujours en vigueur) ; `docs/historique/rapports/REPORT-LABO-MUSIQUE.md` (architecture : `sequenceur.ts` pur, `lecteur.ts`, `partitions.json`).
- Code : `apps/web/src/lib/musique/lecteur.ts` (façade Web Audio, autoplay policy déjà gérée au labo), `apps/web/src/pages/LaboMusique.svelte` (le réglage volume existe déjà au labo — même pattern), `apps/web/src/pages/Login.svelte`, `Lobby.svelte`, `CadreLobby.svelte`, `App.svelte`.
- Baseline : suites vertes (web **810**), `schemaVersion` 28, `main` sur `108c2ca` ou après. `git status` avant de commencer ; fichiers non trackés d'Erik jamais touchés.
- Pièges : **autoplay policy** (l'audio ne démarre qu'après un geste utilisateur — réutiliser la gestion déjà écrite au labo, « Cliquer pour activer le son ») ; jamais de `:global(html/body)` (test anti-récidive) ; Vite 5174 ; captures AVANT commit ; UN SEUL worker 8787 si e2e.

## 1. Contexte (en 60 secondes)

Les 5 thèmes du labo sont validés à l'oreille mais ne jouent NULLE PART dans le jeu : pas de musique au menu, au lobby, ni en partie, et aucun réglage de volume persistant. Tranche 2a pose le SOCLE : le thème Menu aux écrans d'accueil + les réglages audio dont 2b (musique par ère) et 2c (SFX) dépendront. Les réponses Erik aux questions 2b (ère du joueur seule / volume discret en partie) ne bloquent PAS cette tranche — elles seront cadrées au lancement de 2b.

## 2. Décisions tranchées (défauts du pilot — veto Erik possible)

| # | Décision | Valeur |
|---|---|---|
| D1 | Où la musique joue en 2a | **Login (écran-titre) + Lobby + Salle d'attente** — thème `menu` (« Aube d'Empire ») en boucle sans couture. Rien dans la partie (2b) |
| D2 | Démarrage | Après le premier geste utilisateur (clic/touche n'importe où) — bandeau discret « 🔊 Cliquer pour la musique » tant que l'audio n'est pas déverrouillé, miroir du labo ; pas de son imposé à l'ouverture |
| D3 | Réglages | Panneau audio compact (icône 🔊 dans l'en-tête du lobby, ouvrant un popover) : **Volume musique** (curseur, le volume effets apparaît grisé « tranche 2c »), bouton **Mute** (persiste), lecture/stop de la musique d'accueil |
| D4 | Persistance | `localStorage` (clé `audio.reglages`) — volume, mute, déverrouillage audio déjà consenti. Hors état moteur, hors serveur, `schemaVersion` intacte |
| D5 | Continuité | La musique NE SE RESTART PAS quand on navigue login → lobby → attente : le lecteur est un **singleton** au niveau app (module importé une fois), le thème continue tant qu'on reste dans les écrans 2a. Entrer en partie = fondu de sortie (prépare 2b) |
| D6 | Volume par défaut | 60 % (discret mais présent), mute par défaut NON (mais rien ne joue avant le premier clic de toute façon — D2) |
| D7 | Chanson unique en 2a | Le thème `menu` UNIQUEMENT au menu/lobby — les thèmes d'ère restent exclusifs au labo jusqu'à 2b |

## 3. Mission

1. **L1 service app-audio** (`apps/web/src/lib/musique/audio-app.ts` ou similaire) : singleton au-dessus du lecteur existant — état (thème courant, lecture, volume, mute), API `demarrerApresGeste()`, `reglerVolume()`, `couper()`, `fonduSortie()`. Réutilise `lecteur.ts` TEL QUEL (aucune modif du séquenceur/lecteur attendue ; si une modif paraît nécessaire → arrêt-pour-approbation).
2. **L2 écrans** : brancher le démarrage-geste (D2) et la continuité (D5) sur Login/Lobby/Attente via `CadreLobby` (un seul point de câblage) ; en entrant en partie (`Game`), fondu de sortie propre (1-2 s).
3. **L3 panneau réglages** (D3/D4) : popover 🔊 dans l'en-tête du lobby + accessible aussi depuis l'écran de login (mini-icône coin d'écran). Persistance localStorage lue au démarrage de l'app.
4. **L4 tests** (`apps/web/tests/`) : service pur testable sans AudioContext (miroir de l'architecture FSM/séquenceur pur — le scheduling calcule, la façade émet) : démarrage après geste seulement, volume/mute persistés et relus du localStorage, fondu de sortie une seule fois, continuité entre écrans (pas de re-démarrage). Tests d'intégration du popover (svelte). Suite web verte + svelte-check 0.
5. **L5 captures** (devtmp/captures-audio-2a/, 1280×720) : bandeau « cliquer pour la musique » au login, popover réglages ouvert au lobby avec curseur, état muted. AVANT tout commit.

## 4. Critères d'acceptation

1. La musique joue au login/lobby/salle d'attente après le premier clic, ne se redémarre pas en naviguant, s'arrête en fondu en entrant en partie.
2. Le réglage volume + mute persiste entre rechargements de page.
3. Rien ne joue en partie (2b) ; le labo `#/labo-musique` inchangé (ses contrôles restent indépendants).
4. Suites web vertes (aucune assertion changée), svelte-check 0, test anti-`:global` vert ; `schemaVersion` 28 ; zéro modif moteur/serveur ; zéro dépendance npm.
5. `git status` propre ; commit citant AUDIO-2A + D1-D7 ; CI/Deploy vérifiés via API + prod 200 après push sur feu vert d'Erik.
6. Rapport `REPORT-AUDIO-2A.md` (racine) : câblage, captures, arrêt-pour-approbation à l'oreil/à l'œil.

## 5. Périmètre interdit

- **Aucune musique ni SFX en partie** (2b/2c) ; aucun nouveau thème ni timbre ; aucun SoundFont ; aucun asset binaire ; aucune dépendance npm.
- Ne pas toucher au labo `#/labo-musique` (ses contrôles restent locaux au labo) ni aux 5 partitions.
- Aucune modif `packages/rules`, `apps/server`, `packages/shared` ; zéro intéraction avec le condensé Jev.
- Fichiers non trackés d'Erik : jamais touchés.

## 6. Fin de session

Rapport + captures → **arrêt-pour-approbation à l'oreille** (Erik écoute au lobby, local ou prod) → feu vert → push → CI/Deploy vérifiés. Rappeler dans le rapport ce qui attend le cadrage 2b (ère du joueur seule ? volume −30 % en partie ?).
