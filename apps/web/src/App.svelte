<script lang="ts">
  // App (L6) : routeur minimal par hash + garde de session.
  // Routes : #/login · #/lobby · #/game/<code> · #/join/<code> (lien d'invitation)
  //         · #/debug/<code> (mode reveal — dev uniquement, L0 Phase 3)
  //         · #/progen (labo de génération procédurale — Phase 6b, sans session :
  //           outil client-side pur, aucune partie ni donnée de jeu).
  //         · #/lab3d (labo spike L0 « vraie 3D » — chantier V1, client-side pur).
  //         · #/atelier (labo d'assets — chantier ATELIER, client-side pur :
  //           catalogue par catégories, isolement, avant/après, notes de session).
  import { onMount } from 'svelte';
  import { session, loadSession } from './lib/session.js';
  import { obtenirServiceAudioApp } from './lib/musique/audio-app.js';
  import Login from './pages/Login.svelte';
  import Lobby from './pages/Lobby.svelte';
  import Attente from './pages/Attente.svelte';
  import Game from './pages/Game.svelte';
  import Join from './pages/Join.svelte';
  import Debug from './pages/Debug.svelte';
  import Progen from './pages/Progen.svelte';
  import Lab3d from './pages/Lab3d.svelte';
  import Atelier from './pages/Atelier.svelte';
  import LaboCombat from './pages/LaboCombat.svelte';
  import LaboRendu from './pages/LaboRendu.svelte';
  import LaboGP from './pages/LaboGP.svelte';
  import LaboCulture from './pages/LaboCulture.svelte';
  import LaboMusique from './pages/LaboMusique.svelte';

  type Route =
    | { page: 'login' }
    | { page: 'lobby' }
    | { page: 'attente'; code: string }
    | { page: 'game'; code: string }
    | { page: 'join'; code: string }
    | { page: 'debug'; code: string }
    | { page: 'progen' }
    | { page: 'lab3d' }
    | { page: 'atelier' }
    | { page: 'labo-combat' }
    | { page: 'labo-rendu' }
    | { page: 'labo-gp' }
    | { page: 'labo-culture' }
    | { page: 'labo-musique' };

  function parseHash(): Route {
    const hash = window.location.hash.replace(/^#/, '') || '/';
    if (hash === '/lobby') return { page: 'lobby' };
    if (hash === '/progen') return { page: 'progen' };
    if (hash === '/lab3d') return { page: 'lab3d' };
    if (hash === '/atelier') return { page: 'atelier' };
    if (hash === '/labo-combat') return { page: 'labo-combat' };
    if (hash === '/labo-rendu') return { page: 'labo-rendu' };
    if (hash === '/labo-gp') return { page: 'labo-gp' };
    if (hash === '/labo-culture') return { page: 'labo-culture' };
    if (hash === '/labo-musique') return { page: 'labo-musique' };
    const attente = /^\/attente\/([A-Z0-9]{6})$/.exec(hash);
    if (attente) return { page: 'attente', code: attente[1]! };
    const game = /^\/game\/([A-Z0-9]{6})$/.exec(hash);
    if (game) return { page: 'game', code: game[1]! };
    const join = /^\/join\/([A-Z0-9]{6})$/.exec(hash);
    if (join) return { page: 'join', code: join[1]! };
    const debug = /^\/debug\/([A-Z0-9]{6})$/.exec(hash);
    if (debug) return { page: 'debug', code: debug[1]! };
    return { page: 'login' };
  }

  let route = $state<Route>(parseHash());

  function onHashChange(): void {
    route = parseHash();
  }

  // AUDIO-2A (D2/D5) : un seul point de câblage au niveau app — premier geste
  // utilisateur = déverrouillage audio, puis navigation = continuité entre
  // écrans d'accueil (login/lobby/attente) et fondu de sortie en partie.
  const audio = obtenirServiceAudioApp();
  function surPremierGeste(): void {
    audio.demarrerApresGeste();
    window.removeEventListener('pointerdown', surPremierGeste);
    window.removeEventListener('keydown', surPremierGeste);
  }

  onMount(() => {
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('pointerdown', surPremierGeste);
    window.addEventListener('keydown', surPremierGeste);
    void loadSession().then((me) => {
      // Connecté et atterrissage par défaut → lobby.
      if (me && route.page === 'login') window.location.hash = '#/lobby';
    });
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('pointerdown', surPremierGeste);
      window.removeEventListener('keydown', surPremierGeste);
    };
  });

  // AUDIO-2A (D5) : écran courant du service audio (accueil ↔ partie).
  $effect(() => {
    audio.entrerEcran(
      route.page === 'game' || route.page === 'debug' ? 'partie' : 'accueil',
    );
  });
</script>

{#if route.page === 'atelier'}
  <!-- Atelier d'assets (chantier ATELIER) : indépendant de la session —
       client-side pur, aucune partie ni donnée de jeu (comme #/lab3d). -->
  <Atelier />
{:else if route.page === 'lab3d'}
  <!-- Labo spike L0 (chantier V1) : indépendant de la session — client-side pur,
       aucune partie ni donnée de jeu (comme #/progen, sans appel /api). -->
  <Lab3d />
{:else if route.page === 'labo-combat'}
  <!-- Labo de combat (chantier 2D) : indépendant de la session — client pur,
       le moteur seedé tourne dans le navigateur, aucun appel /api. -->
  <LaboCombat />
{:else if route.page === 'labo-rendu'}
  <!-- Labo de rendu des unités (CALIBRATION-UNITES) : indépendant de la session —
       client pur, cohabitations 1..7 unités / 1..7 nations sur une case (miroir
       #/progen, aucun appel /api). -->
  <LaboRendu />
{:else if route.page === 'labo-gp'}
  <!-- Labo GP-ART (27/09) : indépendant de la session — client pur, les 6
       Personnages Illustres d'Erik à côté du guerrier (calibre), barbare + camp. -->
  <LaboGP />
{:else if route.page === 'labo-culture'}
  <!-- Labo CULTURE-RESSOURCES (02/10) : indépendant de la session — client
       pur, capitale qui travaille l'encens (+2 culture/tour), soie cachée,
       glyphe or direct ; bascule Rites funéraires pour avant/après. -->
  <LaboCulture />
{:else if route.page === 'labo-musique'}
  <!-- Labo LABO-MUSIQUE (tranche 1 audio) : indépendant de la session — client
       pur, partitions en données (partitions.json) + synthé Web Audio natif. -->
  <LaboMusique />
{:else if $session === undefined}
  <p class="loading">Chargement…</p>
{:else if route.page === 'progen'}
  <!-- Labo de génération (Phase 6b) : sans session, aucune connexion requise. -->
  <Progen />
{:else if route.page === 'join'}
  <!-- La page Join gère elle-même la reconnexion si la session est absente. -->
  <Join code={route.code} />
{:else if $session === null}
  <Login />
{:else if route.page === 'lobby'}
  <Lobby />
{:else if route.page === 'attente'}
  <!-- LOBBY-5 : salle d'attente (config éditable par l'hôte, temps réel). -->
  <Attente code={route.code} />
{:else if route.page === 'game'}
  <Game code={route.code} />
{:else if route.page === 'debug'}
  <!-- Mode reveal : la page affiche elle-même l'indisponibilité hors dev. -->
  <Debug code={route.code} />
{:else}
  <Login />
{/if}

<style>
  .loading { font-family: system-ui, sans-serif; margin: 4rem auto; max-width: 20rem; text-align: center; }
</style>
