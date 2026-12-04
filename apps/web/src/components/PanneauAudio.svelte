<script lang="ts">
  /**
   * AUDIO-2A — panneau audio compact (D3) + bandeau autoplay (D2).
   * Utilisé par CadreLobby (icône 🔊 dans l'en-tête, lobby + salle d'attente)
   * et par Login (mini-icône coin d'écran). Le bandeau « Cliquer pour la
   * musique » reste visible tant que l'audio n'est pas déverrouillé par un
   * geste (miroir du labo). Réglages persistés localStorage (D4, audio-app.ts).
   */
  import { onDestroy, onMount } from 'svelte';
  import {
    obtenirServiceAudioApp,
    type EtatAppAudio,
  } from '../lib/musique/audio-app.js';

  interface Props {
    /** 'entete' = dans l'en-tête du CadreLobby ; 'coin' = flottant (Login). */
    variante?: 'entete' | 'coin';
  }
  const { variante = 'entete' }: Props = $props();

  const service = obtenirServiceAudioApp();
  let etat = $state<EtatAppAudio>(service.etat());
  let popoverOuvert = $state(false);
  let racine: HTMLDivElement | null = null;
  let seDesabonner: (() => void) | null = null;

  onMount(() => {
    seDesabonner = service.abonner((suivant) => {
      etat = suivant;
    });
  });

  onDestroy(() => {
    seDesabonner?.();
  });

  function fermerSiExtérieur(e: MouseEvent): void {
    if (popoverOuvert && racine && !racine.contains(e.target as Node)) {
      popoverOuvert = false;
    }
  }

  function onVolumeInput(e: Event): void {
    service.reglerVolume(Number((e.currentTarget as HTMLInputElement).value) / 100);
  }
</script>

<svelte:document onpointerdown={fermerSiExtérieur} />

<div class="audio {variante}" bind:this={racine}>
  {#if !etat.demarre}
    <!-- D2 : bandeau discret tant que l'audio attend le premier geste.
         Le clic global (App.svelte) déverrouille ; un clic ici aussi. -->
    <button
      type="button"
      class="bandeau"
      title="Activer la musique"
      onclick={() => service.demarrerApresGeste()}
    >
      🔊 Cliquer pour la musique
    </button>
  {/if}

  <button
    type="button"
    class="icone"
    class:inactif={etat.mute}
    aria-label="Réglages audio"
    title="Réglages audio"
    aria-expanded={popoverOuvert}
    onclick={() => (popoverOuvert = !popoverOuvert)}
  >
    {etat.mute ? '🔇' : '🔊'}
  </button>

  {#if popoverOuvert}
    <div class="popover panneau" role="dialog" aria-label="Réglages audio">
      <p class="titre">Audio</p>

      <label class="controle">
        <span>Volume musique</span>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={Math.round(etat.volume * 100)}
          oninput={onVolumeInput}
          aria-label="Volume musique"
        />
        <span class="valeur">{Math.round(etat.volume * 100)} %</span>
      </label>

      <label class="controle grise">
        <span>Volume effets</span>
        <input type="range" min="0" max="100" step="1" value="100" disabled aria-label="Volume effets (tranche 2c)" />
        <span class="valeur">2c</span>
      </label>

      <div class="actions">
        <button
          type="button"
          class="or-texte"
          onclick={() => (etat.mute ? service.demasquer() : service.couper())}
        >
          {etat.mute ? 'Réactiver le son' : 'Mute'}
        </button>
        {#if !etat.demarre}
          <button type="button" class="or-texte" onclick={() => service.demarrerApresGeste()}>
            Activer la musique
          </button>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .audio {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    position: relative;
  }
  .audio.coin {
    position: fixed;
    top: 0.8rem;
    right: 1rem;
    z-index: 40;
  }

  .bandeau {
    font: inherit;
    cursor: pointer;
    font-size: 0.78rem;
    white-space: nowrap;
    padding: 0.3rem 0.7rem;
    border-radius: 999px;
    border: 1px solid var(--or, #c9a227);
    background: rgba(201, 162, 39, 0.16);
    color: var(--or-clair, #e8c96a);
  }
  .bandeau:hover {
    box-shadow: 0 0 10px rgba(201, 162, 39, 0.35);
  }

  .icone {
    font: inherit;
    cursor: pointer;
    font-size: 1rem;
    line-height: 1;
    width: 2.1rem;
    height: 2.1rem;
    border-radius: 50%;
    border: 1px solid var(--panneau-bord, rgba(201, 162, 39, 0.55));
    background: rgba(13, 20, 32, 0.88);
    color: var(--or-clair, #e8c96a);
  }
  .icone:hover {
    border-color: var(--or-clair, #e8c96a);
    box-shadow: 0 0 10px rgba(201, 162, 39, 0.35);
  }
  .icone.inactif {
    opacity: 0.6;
  }

  .popover {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 50;
    width: 15rem;
    padding: 0.7rem 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .titre {
    margin: 0;
    font-family: var(--serif-or, Georgia, serif);
    font-size: 0.9rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--or-clair, #e8c96a);
  }

  .controle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.78rem;
    color: var(--texte, #e9e4d3);
  }
  .controle input[type='range'] {
    flex: 1;
    accent-color: var(--or, #c9a227);
    cursor: pointer;
  }
  .controle .valeur {
    width: 2.4rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--or-clair, #e8c96a);
  }
  .controle.grise {
    opacity: 0.45;
  }
  .controle.grise input {
    cursor: not-allowed;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    border-top: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    padding-top: 0.55rem;
  }
  .or-texte {
    font: inherit;
    cursor: pointer;
    flex: 1;
    background: transparent;
    border: 1px solid var(--panneau-bord, rgba(201, 162, 39, 0.55));
    color: var(--or-clair, #e8c96a);
    border-radius: 6px;
    padding: 0.3rem 0.6rem;
    font-size: 0.76rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .or-texte:hover {
    border-color: var(--or-clair, #e8c96a);
    box-shadow: 0 0 10px rgba(201, 162, 39, 0.35);
  }
</style>
