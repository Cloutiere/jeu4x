# REPORT-AUDIO-2A — Socle audio en jeu : musique au menu/lobby + réglages volume

**Mission livrée le 04/12 — commit local (NON poussé), arrêt-pour-approbation à l'oreille d'Erik.**
Exécution de `HANDOFF-AUDIO-2A.md` (L1-L5, décisions D1-D7 respectées, périmètre interdit respecté).

## 1. Câblage

| Livrable | Fichier | Contenu |
|---|---|---|
| L1 service | `apps/web/src/lib/musique/audio-app.ts` (NOUVEAU) | Machine d'état PURE testable sans AudioContext (lecteur + stockage injectables) : `demarrerApresGeste()` (idempotent — D5, jamais de restart), `reglerVolume()`, `couper()`/`demasquer()`, `fonduSortie()` (UNE seule fois, volume restauré après), `entrerEcran('accueil'\|'partie')`. Singleton `obtenirServiceAudioApp()` au niveau app. `lecteur.ts` réutilisé **TEL QUEL** (zéro modif) — le fondu est obtenu par `setVolume(0)` (lissé par le `setTargetAtTime` déjà écrit du lecteur) puis `stop()` après 1,2 s. Persistance `localStorage` clé `audio.reglages` `{volume, mute}` (D4), repli sûr sur défauts D6 (60 %, non muted) si corrompue. Lecteur réel créé paresseusement (jamais avant le premier geste). |
| L2 câblage | `apps/web/src/App.svelte` | UN SEUL point de câblage au niveau app : `pointerdown`/`keydown` global → `demarrerApresGeste()` (retirés après le premier) ; `$effect` sur la route → `entrerEcran('partie')` pour `#/game` et `#/debug`, `'accueil'` sinon (login/lobby/attente = continuité D5, fondu en entrant en partie). |
| L3 panneau | `apps/web/src/components/PanneauAudio.svelte` (NOUVEAU) | Bandeau « 🔊 Cliquer pour la musique » tant que l'audio n'est pas déverrouillé (D2, miroir labo) + icône 🔊/🔇 ouvrant le popover : curseur **Volume musique**, curseur **Volume effets** grisé « 2c » (D3), bouton **Mute** (persiste), bouton Activer la musique si pas encore déverrouillé. Variante `entete` (CadreLobby → lobby + salle d'attente) et `coin` (flottant sur Login, D3). Fermeture au clic extérieur via `svelte:document`. |
| L2 écrans | `apps/web/src/pages/Login.svelte`, `apps/web/src/components/CadreLobby.svelte` | `<PanneauAudio variante="coin" />` sur Login ; `<PanneauAudio variante="entete" />` dans le panneau compte de l'en-tête du CadreLobby (donc Lobby **et** Attente via le cadre commun). |
| L4 tests | `apps/web/tests/audio-app.test.ts` (NOUVEAU, 14 tests) | Démarrage après geste seulement ; gestes répétés = 1 seul `play` (continuité) ; mute → déverrouille sans jouer, réactivation → joue ; volume+mute persistés dans `audio.reglages` et relus par un second service (rechargement) ; réglages corrompus → repli défauts bornés ; fondu une seule fois (fake timers), volume restauré, rien ne rejoue en partie, reprise au retour accueil ; navigation accueil↔accueil sans redémarrage ; câblage App/Login/CadreLobby/Lobby/Attente ; compilation PanneauAudio ; labo `#/labo-musique` sans import du socle (inchangé) ; anti-`:global(html/body)` sur tous les fichiers touchés ; zéro dépendance. |

## 2. Vérifications

- **Suite web : 824 verts** (baseline 810 + 14 nouveaux, aucune assertion changée) — `npm test` apps/web.
- **svelte-check : 0 erreur** (26 avertissements préexistants, inchangés).
- Test anti-`:global` (pas-global-html-body.test.ts) vert dans la suite ; aucun `:global` dans les nouveaux fichiers.
- `schemaVersion` 28 intacte ; **zéro modif** `packages/rules` / `apps/server` / `packages/shared` ; zéro dépendance npm ; zéro asset binaire.
- Lecteur/séquenceur/partitions du labo non touchés (assertion de test + diff).

## 3. Captures (AVANT commit) — `devtmp/captures-audio-2a/` (1280×720)

1. `01-login-bandeau.png` — bandeau « 🔊 Cliquer pour la musique » + mini-icône coin d'écran au login.
2. `02-lobby-popover.png` — popover réglages ouvert au lobby : volume musique 60 %, volume effets grisé « 2c », Mute + Activer la musique, bandeau encore visible (audio pas déverrouillé).
3. `03-lobby-audio-actif.png` — non produite : la lecture audio bloque la capture du compositeur (timeout `screenshot`) ; remplacée par la vérification DOM : après un vrai clic (CUA) sur le bandeau → bandeau disparu, icône 🔊. **L'écoute réelle est précisément l'arrêt-pour-approbation d'Erik.**
4. `04-lobby-muted.png` — état muted : icône 🔇, bouton « Réactiver le son », `localStorage audio.reglages = {"volume":0.6,"mute":true}`.

Parcours vérifié dans le navigateur (Vite 5174 + worker 8787, UN SEUL worker — un Vite résiduel périmé sur 5174 a été retiré avant) : login → stub login → lobby avec bandeau continu (pas de re-démarrage, même instance au niveau app) → clic réel = déverrouillage → Mute persisté → **reload** : mute relu du localStorage (icône 🔇), bandeau de retour (normal : l'autoplay policy exige un geste par chargement de page — D2), toujours au lobby.

## 4. Pièges rencontrés

- Port 5174 occupé par un Vite résiduel (piège connu du stale proxy) → process tué, Vite relancé frais.
- Les clics `locator.click()` Playwright timeout sur cette app → actions via `dispatchEvent` (popover) et `cua.click` (le geste de déverrouillage audio devait être un vrai clic de toute façon — un clic synthétique ne compte pas pour l'autoplay policy).
- `tab.screenshot()` timeout pendant la lecture audio → captures faites en état non-lecture ou après mute ; vérifications d'état par DOM/localStorage.

## 5. Arrêt-pour-approbation (à l'oreille)

**Rien n'est poussé.** Erik écoute au lobby (local : Vite 5174 + worker 8787, ou prod après push) :
1. musique au login/lobby/salle d'attente après le premier clic (thème « Aube d'Empire », boucle sans couture) ;
2. naviguer login → lobby → attente sans que la musique ne se redémarre ;
3. curseur volume à chaud, Mute persistant au reload ;
4. entrer en partie = fondu de sortie ~1,2 s, silence en partie.

Feu vert → push → CI/Deploy vérifiés via API + prod 200.

## 6. Ce qui attend le cadrage 2b (rappel handoff)

- L'ère jouée en partie : ère du joueur seule ? (question ouverte Erik)
- Volume discret en partie : −30 % du volume musique ? (question ouverte Erik)
- Le fondu de sortie 2a (1,2 s) prépare déjà cette tranche ; `entrerEcran('accueil')` rejouera le thème de l'ère au retour.
- 2c : le curseur « Volume effets » grisé du popover n'attend que la coche.
