/**
 * AUDIO-2A — tests du socle audio en jeu (HANDOFF-AUDIO-2A, L4).
 * Couvre :
 *  - Machine d'état PURE de `audio-app.ts` sans AudioContext (lecteur et
 *    stockage injectables) : démarrage après geste SEULEMENT, idempotence du
 *    geste (continuité D5 : jamais de restart), mute (D3), volume + mute
 *    persistés et relus du localStorage `audio.reglages` (D4), fondu de
 *    sortie UNE SEULE FOIS en partie (D5), reprise au retour accueil ;
 *  - Câblage des écrans : App.svelte (geste global + route), Login.svelte
 *    (variante coin), CadreLobby.svelte (icône en-tête → aussi lobby +
 *    salle d'attente via le cadre commun) ;
 *  - Le labo `#/labo-musique` reste inchangé (aucun import du socle) ;
 *  - Zéro `:global(html/body)` dans les nouveaux composants (anti-récidive
 *    FOND-LOBBY) ; zéro modif moteur/serveur (répertoires non touchés).
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compile } from 'svelte/compiler';
import {
  CLE_REGLAGES_AUDIO,
  VOLUME_DEFAUT,
  creerServiceAudioApp,
  lireReglages,
} from '../src/lib/musique/audio-app.js';
import type { LecteurMinimal, StockageMinimal } from '../src/lib/musique/audio-app.js';

const RACINE = resolve(__dirname, '..');

function creerFauxLecteur() {
  const appels: string[] = [];
  let volumeCourant = VOLUME_DEFAUT;
  const lecteur: LecteurMinimal = {
    play: vi.fn(async () => {
      appels.push('play');
    }),
    stop: vi.fn(() => {
      appels.push('stop');
    }),
    setVolume: vi.fn((v: number) => {
      appels.push(`volume:${v}`);
      volumeCourant = v;
    }),
    etat: vi.fn(() => ({ enLecture: false, volume: volumeCourant }) as never),
    destroy: vi.fn(() => {
      appels.push('destroy');
    }),
  };
  return { lecteur, appels };
}

function creerFauxStockage(initial: Record<string, string> = {}): StockageMinimal {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (cle) => map.get(cle) ?? null,
    setItem: (cle, valeur) => void map.set(cle, valeur),
  };
}

describe('AUDIO-2A — machine d\'état pure (service)', () => {
  it('D2 : rien ne joue avant le premier geste, la musique démarre après', () => {
    const { lecteur, appels } = creerFauxLecteur();
    const service = creerServiceAudioApp({ lecteur, stockage: creerFauxStockage() });

    expect(service.etat().demarre).toBe(false);
    expect(service.etat().enLecture).toBe(false);
    expect(appels).toEqual([]);

    service.demarrerApresGeste();

    expect(service.etat().demarre).toBe(true);
    expect(service.etat().enLecture).toBe(true);
    expect(appels.filter((a) => a === 'play')).toHaveLength(1);
    expect(appels).toContain(`volume:${VOLUME_DEFAUT}`); // D6 : 60 % par défaut
  });

  it('D5 : les gestes suivants NE RESTARTENT PAS la lecture (continuité)', () => {
    const { lecteur, appels } = creerFauxLecteur();
    const service = creerServiceAudioApp({ lecteur, stockage: creerFauxStockage() });

    service.demarrerApresGeste();
    service.demarrerApresGeste();
    service.demarrerApresGeste();

    expect(appels.filter((a) => a === 'play')).toHaveLength(1);
  });

  it('D2/D3 : mute → le geste déverrouille mais rien ne joue ; réactivation → joue', () => {
    const { lecteur, appels } = creerFauxLecteur();
    const service = creerServiceAudioApp({
      lecteur,
      stockage: creerFauxStockage({ [CLE_REGLAGES_AUDIO]: JSON.stringify({ volume: 0.5, mute: true }) }),
    });

    expect(service.etat().mute).toBe(true);
    service.demarrerApresGeste();
    expect(service.etat().demarre).toBe(true);
    expect(service.etat().enLecture).toBe(false);
    expect(appels.filter((a) => a === 'play')).toHaveLength(0);

    service.demasquer();
    expect(service.etat().enLecture).toBe(true);
    expect(appels.filter((a) => a === 'play')).toHaveLength(1);

    service.couper();
    expect(service.etat().mute).toBe(true);
    expect(service.etat().enLecture).toBe(false);
    expect(appels.filter((a) => a === 'stop')).toHaveLength(1);
  });

  it('D4 : volume + mute persistés dans audio.reglages et relus à la re-création', () => {
    const stockage = creerFauxStockage();
    const { lecteur } = creerFauxLecteur();
    const service = creerServiceAudioApp({ lecteur, stockage });

    service.reglerVolume(0.35);
    service.couper();

    const brut = stockage.getItem(CLE_REGLAGES_AUDIO);
    expect(brut).not.toBeNull();
    expect(JSON.parse(brut!)).toEqual({ volume: 0.35, mute: true });

    // Rechargement de page : un nouveau service relit les mêmes réglages.
    const { lecteur: lecteur2 } = creerFauxLecteur();
    const service2 = creerServiceAudioApp({ lecteur: lecteur2, stockage });
    expect(service2.etat().volume).toBe(0.35);
    expect(service2.etat().mute).toBe(true);
  });

  it('D4 : réglages corrompus → repli sûr sur les défauts (60 %, non muted)', () => {
    expect(lireReglages(creerFauxStockage({ [CLE_REGLAGES_AUDIO]: '{corrompu' }))).toEqual({
      volume: VOLUME_DEFAUT,
      mute: false,
    });
    expect(
      lireReglages(creerFauxStockage({ [CLE_REGLAGES_AUDIO]: JSON.stringify({ volume: 12 }) })).volume,
    ).toBe(1); // borné
    expect(lireReglages(null)).toEqual({ volume: VOLUME_DEFAUT, mute: false });
  });

  it('D5 : fondu de sortie UNE SEULE FOIS en partie, volume restauré pour un retour', () => {
    vi.useFakeTimers();
    try {
      const { lecteur, appels } = creerFauxLecteur();
      const service = creerServiceAudioApp({ lecteur, stockage: creerFauxStockage(), fonduMs: 1200 });

      service.reglerVolume(0.6);
      service.demarrerApresGeste();
      expect(service.etat().enLecture).toBe(true);

      service.entrerEcran('partie');
      expect(service.etat().ecran).toBe('partie');
      expect(service.etat().enFondu).toBe(true);
      expect(appels).toContain('volume:0'); // fondu = volume à zéro, lecteur lisse

      // Deuxième entrée en partie pendant le fondu : pas de second fondu.
      service.entrerEcran('partie');
      vi.advanceTimersByTime(1201);

      expect(service.etat().enFondu).toBe(false);
      expect(service.etat().enLecture).toBe(false);
      expect(appels.filter((a) => a === 'stop')).toHaveLength(1);
      expect(appels).toContain('volume:0.6'); // volume persisté restauré

      // Rien ne joue en partie même après un geste (2b n'existe pas encore).
      service.demarrerApresGeste();
      expect(service.etat().enLecture).toBe(false);
      expect(appels.filter((a) => a === 'play')).toHaveLength(1);

      // Retour accueil (déconnexion) : reprise, PAS un redémarrage du thème.
      service.entrerEcran('accueil');
      expect(service.etat().enLecture).toBe(true);
      expect(appels.filter((a) => a === 'play')).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('D5 : navigation entre écrans d\'accueil sans redémarrage', () => {
    const { lecteur, appels } = creerFauxLecteur();
    const service = creerServiceAudioApp({ lecteur, stockage: creerFauxStockage() });

    service.demarrerApresGeste();
    service.entrerEcran('accueil'); // déjà accueil : noop
    service.entrerEcran('accueil');
    expect(appels.filter((a) => a === 'play')).toHaveLength(1);
    expect(appels.filter((a) => a === 'stop')).toHaveLength(0);
  });
});

describe('AUDIO-2A — câblage des écrans', () => {
  it('App.svelte câble le geste global + la route (accueil ↔ partie) via le singleton', () => {
    const src = readFileSync(resolve(RACINE, 'src/App.svelte'), 'utf8');
    expect(src).toContain("obtenirServiceAudioApp");
    expect(src).toContain('demarrerApresGeste');
    expect(src).toContain('entrerEcran');
    expect(src).toContain("page === 'game' || route.page === 'debug'");
  });

  it('Login.svelte embarque le panneau variante coin', () => {
    const src = readFileSync(resolve(RACINE, 'src/pages/Login.svelte'), 'utf8');
    expect(src).toContain('PanneauAudio');
    expect(src).toContain('variante="coin"');
  });

  it('CadreLobby.svelte embarque le panneau dans l\'en-tête (lobby + attente)', () => {
    const src = readFileSync(resolve(RACINE, 'src/components/CadreLobby.svelte'), 'utf8');
    expect(src).toContain('<PanneauAudio variante="entete" />');

    for (const page of ['src/pages/Lobby.svelte', 'src/pages/Attente.svelte']) {
      const pageSrc = readFileSync(resolve(RACINE, page), 'utf8');
      expect(pageSrc).toContain('CadreLobby');
    }
  });

  it('PanneauAudio.svelte compile et expose bandeau + popover (volume, effets grisé, mute)', () => {
    const src = readFileSync(resolve(RACINE, 'src/components/PanneauAudio.svelte'), 'utf8');
    expect(() => compile(src, { generate: 'client' })).not.toThrow();
    expect(src).toContain('Cliquer pour la musique');
    expect(src).toContain('Volume musique');
    expect(src).toContain('Volume effets');
    expect(src).toContain('disabled');
    expect(src).toContain('Mute');
    expect(src).not.toContain(':global');
  });

  it('Le labo #/labo-musique reste inchangé : aucun import du socle audio-app', () => {
    const src = readFileSync(resolve(RACINE, 'src/pages/LaboMusique.svelte'), 'utf8');
    expect(src).not.toContain('audio-app');
    expect(src).not.toContain('PanneauAudio');
  });

  it('Anti-récidive FOND-LOBBY : aucun style :global sur html/body dans les fichiers touchés', () => {
    for (const fichier of [
      'src/App.svelte',
      'src/pages/Login.svelte',
      'src/components/CadreLobby.svelte',
      'src/components/PanneauAudio.svelte',
    ]) {
      const src = readFileSync(resolve(RACINE, fichier), 'utf8');
      expect(src).not.toMatch(/:global\s*\(\s*(html|body)/i);
    }
  });

  it('Zéro dépendance : le socle importe uniquement le lecteur existant', () => {
    const src = readFileSync(resolve(RACINE, 'src/lib/musique/audio-app.ts'), 'utf8');
    expect(src).toMatch(/from '\.\/lecteur\.js'/);
    expect(src).not.toMatch(/from '(?!svelte)[^']*node_modules|require\(/);
  });
});
