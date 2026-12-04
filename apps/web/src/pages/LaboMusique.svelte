<script lang="ts">
  /**
   * LABO-MUSIQUE (#/labo-musique, tranche 1 du chapitre audio — D1..D7).
   * Outil client pur (aucun appel serveur, aucun asset externe) : écoute et
   * calibrage à l'oreille des partitions en données (partitions.json) jouées
   * par le synthétiseur Web Audio natif (lecteur.ts).
   */
  import { onDestroy, onMount } from 'svelte';
  import {
    CATALOGUE_PARTITIONS,
    FACTEURS_TEMPO,
    ORDRE_THEMES,
    creerLecteurMusique,
  } from '../lib/musique/lecteur.js';
  import { construireTimeline, signatureDe } from '../lib/musique/sequenceur.js';
  import type { EtatLecteur, FacteurTempo, ThemeId, TimbreId } from '../lib/musique/types.js';

  const lecteur = creerLecteurMusique('menu');
  let etat = $state<EtatLecteur>(lecteur.etat());
  let afficherJson = $state(false);
  let seDesabonner: (() => void) | null = null;

  const LIBELLES_TIMBRES: Record<TimbreId, string> = {
    nappe: 'Nappe',
    pince: 'Pincé',
    flute: 'Flûte',
    percussion: 'Percu',
  };

  const LIBELLES_TEMPO: Record<FacteurTempo, string> = {
    0.75: '×0,75',
    1: '×1',
    1.25: '×1,25',
  };

  onMount(() => {
    seDesabonner = lecteur.abonner((suivant) => {
      etat = suivant;
    });
  });

  onDestroy(() => {
    seDesabonner?.();
    lecteur.destroy();
  });

  const themeCourant = $derived(CATALOGUE_PARTITIONS[etat.themeId]);
  const bpmEffectif = $derived(Math.round(themeCourant.tempo * etat.facteurTempo));
  // En x/8, le tempo du moteur est celui de la croche : on le dit à l'affichage.
  const uniteTempo = $derived(themeCourant.denominateur === 8 ? ', croche' : '');
  const tempsListe = $derived(
    Array.from({ length: themeCourant.tempsParMesure }, (_, i) => i),
  );
  const jsonCourant = $derived(JSON.stringify(themeCourant, null, 2));

  function dureeThemeNominaleSec(id: ThemeId): number {
    return construireTimeline(CATALOGUE_PARTITIONS[id], 1).dureeTotaleSec;
  }

  function formatTemps(sec: number): string {
    const total = Math.max(0, Math.floor(sec));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  async function onActiverAudio(): Promise<void> {
    await lecteur.activerAudio();
  }

  async function onPlay(): Promise<void> {
    await lecteur.play();
  }

  function onStop(): void {
    lecteur.stop();
  }

  async function onChoisirTheme(id: ThemeId): Promise<void> {
    await lecteur.setTheme(id);
  }

  function onVolumeInput(e: Event): void {
    const valeur = Number((e.currentTarget as HTMLInputElement).value);
    lecteur.setVolume(valeur / 100);
  }

  function onBoucleChange(e: Event): void {
    lecteur.setBoucle((e.currentTarget as HTMLInputElement).checked);
  }

  function onTempo(facteur: FacteurTempo): void {
    lecteur.setTempoFacteur(facteur);
  }
</script>

<main class="labo-musique">
  <header class="entete">
    <div class="entete-gauche">
      <h1>Labo musique — composition par code</h1>
      <p class="sous-titre">
        Partitions en données (<code>partitions.json</code>) · Synthétiseur Web Audio natif · Zéro asset externe
      </p>
    </div>
    <a class="retour-lobby" href="#/lobby">← Lobby</a>
  </header>

  {#if etat.etatAudio === 'inactif'}
    <section class="bandeau-autoplay panneau" aria-live="polite">
      <div class="bandeau-texte">
        <strong>Audio en attente de geste utilisateur</strong>
        <span>
          Les navigateurs bloquent le son tant qu'aucun clic n'a eu lieu. Cliquez pour activer le synthétiseur (ou directement sur Lecture).
        </span>
      </div>
      <button type="button" class="bouton-activer" onclick={onActiverAudio}>
        Cliquer pour activer le son
      </button>
    </section>
  {:else if etat.etatAudio === 'indisponible'}
    <section class="bandeau-autoplay panneau erreur" aria-live="polite">
      <span>Web Audio API indisponible dans cet environnement.</span>
    </section>
  {/if}

  <section class="themes" aria-label="Sélecteur de thème">
    {#each ORDRE_THEMES as id}
      {@const t = CATALOGUE_PARTITIONS[id]}
      {@const actif = etat.themeId === id}
      <button
        type="button"
        class="carte-theme panneau"
        class:actif
        aria-pressed={actif}
        onclick={() => onChoisirTheme(id)}
      >
        <div class="carte-haut">
          <span class="carte-titre">{t.titre}</span>
          {#if actif && etat.enLecture}
            <span class="pastille-lecture">En lecture</span>
          {/if}
        </div>
        <p class="carte-intention">{t.intention}</p>
        <div class="carte-meta">
          <span class="badge">{t.gamme}</span>
          <span class="badge">{t.tempo} BPM{t.denominateur === 8 ? ' (croche)' : ''} · {signatureDe(t)}</span>
          <span class="badge">{t.mesures.length} mes. · {formatTemps(dureeThemeNominaleSec(id))}</span>
        </div>
      </button>
    {/each}
  </section>

  <section class="transport panneau" aria-label="Transport et calibrage">
    <div class="transport-commandes">
      <button
        type="button"
        class="btn-transport btn-play"
        onclick={onPlay}
        aria-label="Lire le thème"
      >
        {etat.enLecture ? '↻ Relancer' : '▶ Lecture'}
      </button>
      <button
        type="button"
        class="btn-transport"
        onclick={onStop}
        disabled={!etat.enLecture}
        aria-label="Arrêter la lecture"
      >
        ■ Stop
      </button>
      <label class="toggle-boucle">
        <input type="checkbox" checked={etat.boucle} onchange={onBoucleChange} />
        <span>Boucle sans couture</span>
      </label>
    </div>

    <div class="calibrage">
      <label class="controle-volume">
        <span class="libelle">Volume musique</span>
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

      <div class="controle-tempo" role="group" aria-label="Multiplicateur de tempo">
        <span class="libelle">Tempo ({bpmEffectif} BPM{uniteTempo})</span>
        <div class="boutons-tempo">
          {#each FACTEURS_TEMPO as f}
            <button
              type="button"
              class="btn-tempo"
              class:actif={etat.facteurTempo === f}
              aria-pressed={etat.facteurTempo === f}
              onclick={() => onTempo(f)}
            >
              {LIBELLES_TEMPO[f]}
            </button>
          {/each}
        </div>
      </div>
    </div>

    <div class="suivi-temps">
      <div class="metronome" aria-label="Métronome visuel">
        <span class="libelle">Temps</span>
        <div class="pastilles-temps">
          {#each tempsListe as tIdx}
            <span
              class="pastille-temps"
              class:fort={tIdx === 0 || (themeCourant.tempsParMesure === 6 && tIdx === 3)}
              class:allumee={etat.enLecture && etat.position.tempsIndex === tIdx}
            >
              {tIdx + 1}
            </span>
          {/each}
        </div>
      </div>

      <div class="progression-bloc">
        <div class="progression-infos">
          <span>
            Mesure <strong>{etat.position.mesureIndex + 1}</strong> / {themeCourant.mesures.length}
            {#if themeCourant.mesures[etat.position.mesureIndex]?.section}
              · Section <strong>{themeCourant.mesures[etat.position.mesureIndex]?.section}</strong>
            {/if}
          </span>
          <span class="chrono">
            {formatTemps(etat.position.tempsDansCycleSec)} / {formatTemps(etat.position.dureeTotaleSec)}
          </span>
        </div>
        <div class="barre-progression" role="progressbar" aria-valuenow={Math.round(etat.position.progression * 100)} aria-valuemin="0" aria-valuemax="100">
          <div class="barre-remplissage" style={`width: ${(etat.position.progression * 100).toFixed(2)}%`}></div>
        </div>
      </div>
    </div>
  </section>

  <section class="partition panneau" aria-label="Partition courante">
    <div class="partition-entete">
      <div>
        <h2>Partition — {themeCourant.titre}</h2>
        <p class="partition-meta">
          Gamme <strong>{themeCourant.gamme}</strong> · Tempo {themeCourant.tempo} BPM{uniteTempo} (effectif {bpmEffectif} BPM) ·
          Signature {signatureDe(themeCourant)} · {themeCourant.mesures.length} mesures
        </p>
      </div>
      <button
        type="button"
        class="btn-json"
        onclick={() => (afficherJson = !afficherJson)}
      >
        {afficherJson ? 'Vue mesures' : 'Voir JSON'}
      </button>
    </div>

    {#if afficherJson}
      <pre class="json-brut">{jsonCourant}</pre>
    {:else}
      <div class="grille-mesures">
        {#each themeCourant.mesures as mesure, i}
          {@const active = etat.enLecture && etat.position.mesureIndex === i}
          <article class="cellule-mesure" class:active>
            <div class="mesure-haut">
              <span class="mesure-num">m.{i + 1}</span>
              {#if mesure.section}
                <span class="mesure-section">{mesure.section}</span>
              {/if}
              <span class="mesure-accord">{mesure.accord}</span>
            </div>
            <div class="mesure-timbre">
              <span>{LIBELLES_TIMBRES[mesure.timbre]}</span>
              <span class="mesure-acc">· {mesure.accompagnement ?? 'nappe'}</span>
              {#if mesure.percussion && mesure.percussion.length > 0}
                <span class="mesure-percu">· percu ×{mesure.percussion.length}</span>
              {/if}
            </div>
            <div class="mesure-notes">
              {#each mesure.motif as note}
                <span class="note-pilule" class:silence={note.pitch === 'R'}>
                  {note.pitch === 'R' ? '—' : note.pitch}
                  <small>{note.duree}</small>
                </span>
              {/each}
            </div>
          </article>
        {/each}
      </div>
    {/if}
  </section>
</main>

<style>
  /* ⚠ JAMAIS de style global sur html/body ici (interdiction structurelle
     FOND-LOBBY, test pas-global-html-body.test.ts). Décor scopé sur ce main. */
  main.labo-musique {
    min-height: 100vh;
    box-sizing: border-box;
    padding: 1rem 1.4rem 1.8rem;
    background: radial-gradient(circle at 20% 0%, #152136 0%, var(--encre, #0d1420) 68%);
    color: var(--texte, #e9e4d3);
    font-family: system-ui, -apple-system, sans-serif;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }

  .entete {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    border-bottom: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    padding-bottom: 0.6rem;
  }

  .entete h1 {
    margin: 0;
    font-family: var(--serif-or, Georgia, serif);
    font-size: 1.3rem;
    color: var(--or-clair, #e8c96a);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .sous-titre {
    margin: 0.2rem 0 0;
    font-size: 0.82rem;
    color: var(--texte-doux, #b6ad93);
  }

  .sous-titre code {
    color: var(--or-clair, #e8c96a);
    font-size: 0.8rem;
  }

  .retour-lobby {
    color: var(--or-clair, #e8c96a);
    text-decoration: none;
    border: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    padding: 0.35rem 0.75rem;
    border-radius: 6px;
    font-size: 0.85rem;
    white-space: nowrap;
  }
  .retour-lobby:hover {
    border-color: var(--or, #c9a227);
  }

  .bandeau-autoplay {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.65rem 1rem;
    border-color: var(--or, #c9a227);
    background: rgba(201, 162, 39, 0.12);
  }
  .bandeau-autoplay.erreur {
    border-color: #d9776b;
    background: rgba(217, 119, 107, 0.14);
  }

  .bandeau-texte {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    font-size: 0.84rem;
  }
  .bandeau-texte strong {
    color: var(--or-clair, #e8c96a);
  }
  .bandeau-texte span {
    color: var(--texte-doux, #b6ad93);
  }

  .bouton-activer {
    padding: 0.45rem 1rem;
    border-radius: 7px;
    border: 1px solid var(--or, #c9a227);
    background: linear-gradient(180deg, rgba(232, 201, 106, 0.3), rgba(138, 109, 26, 0.28));
    color: #f7ecc8;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .bouton-activer:hover {
    box-shadow: 0 0 14px rgba(201, 162, 39, 0.45);
  }

  .themes {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.65rem;
  }

  .carte-theme {
    text-align: left;
    padding: 0.7rem 0.75rem;
    cursor: pointer;
    color: var(--texte, #e9e4d3);
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .carte-theme:hover {
    border-color: var(--panneau-bord, rgba(201, 162, 39, 0.55));
  }
  .carte-theme.actif {
    border-color: var(--or, #c9a227);
    box-shadow: 0 0 16px rgba(201, 162, 39, 0.28), inset 0 0 12px rgba(201, 162, 39, 0.1);
  }

  .carte-haut {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .carte-titre {
    font-family: var(--serif-or, Georgia, serif);
    font-size: 0.98rem;
    color: var(--or-clair, #e8c96a);
    font-weight: 600;
  }
  .pastille-lecture {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: rgba(87, 192, 122, 0.2);
    color: #7ee29f;
    border: 1px solid rgba(87, 192, 122, 0.55);
    white-space: nowrap;
    flex: none;
  }

  .carte-intention {
    margin: 0;
    font-size: 0.78rem;
    color: var(--texte-doux, #b6ad93);
    line-height: 1.35;
  }
  .carte-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-top: auto;
  }

  .transport {
    padding: 0.8rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .transport-commandes {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .btn-transport {
    padding: 0.42rem 0.95rem;
    border-radius: 6px;
    border: 1px solid var(--panneau-bord, rgba(201, 162, 39, 0.55));
    background: rgba(201, 162, 39, 0.14);
    color: var(--texte, #e9e4d3);
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
  }
  .btn-transport:hover:not(:disabled) {
    border-color: var(--or-clair, #e8c96a);
    box-shadow: 0 0 10px rgba(201, 162, 39, 0.32);
  }
  .btn-transport:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .btn-play {
    background: linear-gradient(180deg, rgba(232, 201, 106, 0.32), rgba(138, 109, 26, 0.26));
    border-color: var(--or, #c9a227);
    color: #f7ecc8;
  }

  .toggle-boucle {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.85rem;
    color: var(--texte, #e9e4d3);
    cursor: pointer;
    margin-left: 0.35rem;
  }

  .calibrage {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1.4rem;
    padding-top: 0.55rem;
    border-top: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
  }

  .libelle {
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--texte-doux, #b6ad93);
  }

  .controle-volume {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    flex: 1;
    min-width: 15rem;
  }
  .controle-volume input[type='range'] {
    flex: 1;
    accent-color: var(--or, #c9a227);
    cursor: pointer;
  }
  .controle-volume .valeur {
    width: 3.2rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--or-clair, #e8c96a);
    font-size: 0.86rem;
    font-weight: 600;
  }

  .controle-tempo {
    display: flex;
    align-items: center;
    gap: 0.65rem;
  }
  .boutons-tempo {
    display: inline-flex;
    gap: 0.35rem;
  }
  .btn-tempo {
    padding: 0.28rem 0.65rem;
    border-radius: 5px;
    border: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    background: rgba(16, 26, 42, 0.8);
    color: var(--texte, #e9e4d3);
    font-size: 0.82rem;
    cursor: pointer;
  }
  .btn-tempo.actif {
    border-color: var(--or, #c9a227);
    background: rgba(201, 162, 39, 0.25);
    color: var(--or-clair, #e8c96a);
    font-weight: 700;
  }

  .suivi-temps {
    display: flex;
    align-items: center;
    gap: 1.2rem;
    padding-top: 0.55rem;
    border-top: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
  }

  .metronome {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }
  .pastilles-temps {
    display: flex;
    gap: 0.35rem;
  }
  .pastille-temps {
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.72rem;
    border: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    color: var(--texte-doux, #b6ad93);
    background: rgba(10, 16, 27, 0.7);
  }
  .pastille-temps.fort {
    border-color: var(--panneau-bord, rgba(201, 162, 39, 0.55));
  }
  .pastille-temps.allumee {
    background: var(--or, #c9a227);
    color: #0d1420;
    font-weight: 700;
    box-shadow: 0 0 10px rgba(232, 201, 106, 0.65);
  }

  .progression-bloc {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .progression-infos {
    display: flex;
    justify-content: space-between;
    font-size: 0.8rem;
    color: var(--texte-doux, #b6ad93);
  }
  .progression-infos strong,
  .chrono {
    color: var(--texte, #e9e4d3);
    font-variant-numeric: tabular-nums;
  }
  .barre-progression {
    height: 6px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
    overflow: hidden;
  }
  .barre-remplissage {
    height: 100%;
    background: linear-gradient(90deg, var(--or-sombre, #8a6d1a), var(--or-clair, #e8c96a));
  }

  .partition {
    padding: 0.8rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .partition-entete {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }
  .partition-entete h2 {
    margin: 0;
    font-family: var(--serif-or, Georgia, serif);
    font-size: 1rem;
    color: var(--or-clair, #e8c96a);
  }
  .partition-meta {
    margin: 0.15rem 0 0;
    font-size: 0.78rem;
    color: var(--texte-doux, #b6ad93);
  }

  .btn-json {
    padding: 0.3rem 0.7rem;
    border-radius: 5px;
    border: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    background: rgba(16, 26, 42, 0.8);
    color: var(--or-clair, #e8c96a);
    font-size: 0.78rem;
    cursor: pointer;
  }
  .btn-json:hover {
    border-color: var(--or, #c9a227);
  }

  .grille-mesures {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .cellule-mesure {
    background: var(--rangee, rgba(16, 26, 42, 0.82));
    border: 1px solid rgba(201, 162, 39, 0.18);
    border-radius: 7px;
    padding: 0.45rem 0.55rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .cellule-mesure.active {
    border-color: var(--or-clair, #e8c96a);
    background: rgba(201, 162, 39, 0.16);
    box-shadow: 0 0 12px rgba(201, 162, 39, 0.32);
  }

  .mesure-haut {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.76rem;
  }
  .mesure-num {
    color: var(--texte-doux, #b6ad93);
    font-variant-numeric: tabular-nums;
  }
  .mesure-section {
    font-size: 0.66rem;
    padding: 0.04rem 0.32rem;
    border-radius: 4px;
    background: rgba(201, 162, 39, 0.15);
    color: var(--or-clair, #e8c96a);
  }
  .mesure-accord {
    margin-left: auto;
    font-weight: 700;
    color: var(--or-clair, #e8c96a);
    font-size: 0.84rem;
  }

  .mesure-timbre {
    font-size: 0.7rem;
    color: var(--texte-doux, #b6ad93);
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  .mesure-notes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .note-pilule {
    display: inline-flex;
    align-items: baseline;
    gap: 0.15rem;
    font-size: 0.72rem;
    padding: 0.08rem 0.34rem;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.07);
    color: var(--texte, #e9e4d3);
    font-variant-numeric: tabular-nums;
  }
  .note-pilule small {
    font-size: 0.62rem;
    color: var(--texte-doux, #b6ad93);
  }
  .note-pilule.silence {
    opacity: 0.55;
    font-style: italic;
  }

  .json-brut {
    margin: 0;
    max-height: 24rem;
    overflow: auto;
    padding: 0.75rem;
    border-radius: 6px;
    background: rgba(8, 12, 20, 0.92);
    border: 1px solid rgba(201, 162, 39, 0.2);
    color: #d9d3c1;
    font-size: 0.76rem;
    line-height: 1.4;
  }

  /* 5 cartes de thème : 5 colonnes en large (1280+ et 1920+), 2 à mi-largeur, 1 en étroit. */
  @media (max-width: 1100px) {
    .themes {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 980px) {
    .grille-mesures {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .themes {
      grid-template-columns: 1fr;
    }
  }
</style>
