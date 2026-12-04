/**
 * LABO-MUSIQUE — tests unitaires et d'intégrité (HANDOFF-LABO-MUSIQUE, L4).
 * Couvre :
 *  - Séquencement pur (durées cumulées, boucle sans gap ni chevauchement,
 *    changement de tempo ×0,75 / ×1 / ×1,25, gain borné, fréquences et accords) ;
 *  - Intégrité de `partitions.json` (5 thèmes : menu + ancienne, médiévale,
 *    industrielle, moderne ; champs requis, durées 60-90 s, tous les pitches
 *    dans la gamme déclarée) ;
 *  - Isolation client pur + compilation et câblage de `LaboMusique.svelte`
 *    et de la route `#/labo-musique` dans `App.svelte`.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compile } from 'svelte/compiler';
import {
  CATALOGUE_PARTITIONS,
  FACTEURS_TEMPO,
  ORDRE_THEMES,
  creerLecteurMusique,
} from '../src/lib/musique/lecteur.js';
import {
  bornerGain,
  classeDeHauteur,
  classesDeGamme,
  construireTimeline,
  extraireFenetreBoucle,
  notesAccord,
  pitchesHorsGamme,
  pitchVersMidi,
  positionDe,
  signatureDe,
  validerPartition,
  versFrequence,
} from '../src/lib/musique/sequenceur.js';
import type { ThemeId } from '../src/lib/musique/types.js';

const fetchEspion = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
  throw new Error('LABO-MUSIQUE : appel réseau interdit (outil client pur)');
});

afterAll(() => {
  fetchEspion.mockRestore();
});

describe('LABO-MUSIQUE — séquencement pur', () => {
  it('convertit les hauteurs en fréquences exactes et forme des accords diatoniques justes', () => {
    expect(versFrequence('A4')).toBeCloseTo(440, 6);
    expect(versFrequence('A3')).toBeCloseTo(220, 6);
    expect(versFrequence('C4')).toBeCloseTo(261.6256, 3);

    // D majeur = {D, F#, A}, Bm = {B, D, F#}, Dm = {D, F, A}
    const classesD = new Set(notesAccord('D').map(classeDeHauteur));
    expect([...classesD].sort((a, b) => a - b)).toEqual([2, 6, 9]);

    const classesBm = new Set(notesAccord('Bm').map(classeDeHauteur));
    expect([...classesBm].sort((a, b) => a - b)).toEqual([2, 6, 11]);

    const classesDm = new Set(notesAccord('Dm').map(classeDeHauteur));
    expect([...classesDm].sort((a, b) => a - b)).toEqual([2, 5, 9]);

    // D dorien contient B naturel (11), contrairement à D mineur naturel (Bb = 10).
    const dorien = classesDeGamme('D dorien');
    expect(dorien.has(11)).toBe(true);
    expect(dorien.has(10)).toBe(false);
  });

  it('cumule exactement les durées de mesures sans dérive', () => {
    for (const id of ORDRE_THEMES) {
      const theme = CATALOGUE_PARTITIONS[id];
      const tl = construireTimeline(theme, 1);
      const attenduMesure = (60 / theme.tempo) * theme.tempsParMesure;
      expect(tl.dureeMesureSec).toBeCloseTo(attenduMesure, 9);
      expect(tl.dureeTotaleSec).toBeCloseTo(attenduMesure * theme.mesures.length, 9);
      expect(tl.mesuresDebutSec).toHaveLength(theme.mesures.length);
      for (let i = 0; i < theme.mesures.length; i++) {
        expect(tl.mesuresDebutSec[i]).toBeCloseTo(i * attenduMesure, 9);
      }
      // Tous les événements démarrent dans [0, dureeTotaleSec).
      for (const ev of tl.evenements) {
        expect(ev.debutSec).toBeGreaterThanOrEqual(0);
        expect(ev.debutSec).toBeLessThan(tl.dureeTotaleSec);
      }
    }
  });

  it('boucle sans gap ni chevauchement sur des fenêtres contiguës traversant 2 cycles', () => {
    const theme = CATALOGUE_PARTITIONS.menu;
    const tl = construireTimeline(theme, 1);
    const pas = 0.05; // 50 ms (miroir du scheduler)
    const fin = tl.dureeTotaleSec * 2;
    const collectes = [];
    for (let t = 0; t < fin; t += pas) {
      const finFen = Math.min(fin, t + pas);
      collectes.push(...extraireFenetreBoucle(tl, t, finFen, true));
    }
    // Exactement 2 fois tous les événements de la timeline, sans doublon ni oubli.
    expect(collectes).toHaveLength(tl.evenements.length * 2);

    const cycle0 = collectes.filter((e) => e.cycle === 0);
    const cycle1 = collectes.filter((e) => e.cycle === 1);
    expect(cycle0).toHaveLength(tl.evenements.length);
    expect(cycle1).toHaveLength(tl.evenements.length);

    // Raccord exact : premier événement du cycle 1 exactement à dureeTotaleSec + debutSec(0).
    expect(cycle1[0]!.absoluSec).toBeCloseTo(tl.dureeTotaleSec + cycle0[0]!.debutSec, 9);
    // Aucun événement au-delà du 1er cycle si boucle = false.
    const sansBoucle = extraireFenetreBoucle(tl, 0, tl.dureeTotaleSec * 2, false);
    expect(sansBoucle).toHaveLength(tl.evenements.length);
  });

  it('applique exactement les multiplicateurs de tempo ×0,75 / ×1 / ×1,25 aux timings', () => {
    const theme = CATALOGUE_PARTITIONS.ancienne;
    const tl1 = construireTimeline(theme, 1);
    const tlLent = construireTimeline(theme, 0.75);
    const tlRapide = construireTimeline(theme, 1.25);

    expect(tlLent.dureeTotaleSec).toBeCloseTo(tl1.dureeTotaleSec / 0.75, 9);
    expect(tlRapide.dureeTotaleSec).toBeCloseTo(tl1.dureeTotaleSec / 1.25, 9);

    expect(tlLent.evenements).toHaveLength(tl1.evenements.length);
    expect(tlRapide.evenements).toHaveLength(tl1.evenements.length);

    for (let i = 0; i < tl1.evenements.length; i++) {
      expect(tlLent.evenements[i]!.debutSec).toBeCloseTo(tl1.evenements[i]!.debutSec / 0.75, 9);
      expect(tlRapide.evenements[i]!.debutSec).toBeCloseTo(tl1.evenements[i]!.debutSec / 1.25, 9);
      expect(tlLent.evenements[i]!.dureeSec).toBeCloseTo(tl1.evenements[i]!.dureeSec / 0.75, 9);
      expect(tlRapide.evenements[i]!.dureeSec).toBeCloseTo(tl1.evenements[i]!.dureeSec / 1.25, 9);
    }
  });

  it('borne strictement le gain dans [0, 1] et suit la position en boucle ou finie', () => {
    expect(bornerGain(-0.5)).toBe(0);
    expect(bornerGain(0)).toBe(0);
    expect(bornerGain(0.65)).toBe(0.65);
    expect(bornerGain(1)).toBe(1);
    expect(bornerGain(2.4)).toBe(1);
    expect(bornerGain(Number.NaN)).toBe(0);
    expect(bornerGain(Number.POSITIVE_INFINITY)).toBe(0);

    const tl = construireTimeline(CATALOGUE_PARTITIONS.medievale, 1);
    const pBoucle = positionDe(tl.dureeTotaleSec + 0.01, tl.dureeTotaleSec, tl.dureeMesureSec, tl.tempsParMesure, true);
    expect(pBoucle.cycle).toBe(1);
    expect(pBoucle.mesureIndex).toBe(0);
    expect(pBoucle.termine).toBe(false);

    const pFin = positionDe(tl.dureeTotaleSec + 1, tl.dureeTotaleSec, tl.dureeMesureSec, tl.tempsParMesure, false);
    expect(pFin.termine).toBe(true);
    expect(pFin.progression).toBe(1);
  });
});

describe('LABO-MUSIQUE — intégrité de partitions.json', () => {
  it('contient les 5 thèmes (menu, ancienne, medievale, industrielle, moderne) dans l’ordre du sélecteur', () => {
    const cles = Object.keys(CATALOGUE_PARTITIONS).sort();
    expect(cles).toEqual(['ancienne', 'industrielle', 'medievale', 'menu', 'moderne']);
    expect(ORDRE_THEMES).toEqual(['menu', 'ancienne', 'medievale', 'industrielle', 'moderne']);
    expect(FACTEURS_TEMPO).toEqual([0.75, 1, 1.25]);
  });

  it.each(['menu', 'ancienne', 'medievale', 'industrielle', 'moderne'] as ThemeId[])(
    'thème %s : structure valide, pitches 100 %% dans la gamme déclarée, tempo 70-100 à la noire, durée 60-90 s',
    (id) => {
      const theme = CATALOGUE_PARTITIONS[id];
      expect(validerPartition(id, theme)).toEqual([]);
      expect(pitchesHorsGamme(theme)).toEqual([]);
      // En x/8 le tempo du moteur est celui de la croche : ramené à la noire (÷ 2)
      // pour rester dans la fourchette 70-100 du handoff.
      const tempoNoire = theme.denominateur === 8 ? theme.tempo / 2 : theme.tempo;
      expect(tempoNoire).toBeGreaterThanOrEqual(70);
      expect(tempoNoire).toBeLessThanOrEqual(100);
      const tl = construireTimeline(theme, 1);
      expect(tl.dureeTotaleSec).toBeGreaterThanOrEqual(60);
      expect(tl.dureeTotaleSec).toBeLessThanOrEqual(90);
    },
  );

  it('ESTAMPIE : la médiévale est un 6/8 (36 mesures, 77 s) sur bourdon tonique + quinte, peau aux temps 0 et 3', () => {
    const estampie = CATALOGUE_PARTITIONS.medievale;
    expect(estampie.tempsParMesure).toBe(6);
    expect(estampie.denominateur).toBe(8);
    expect(signatureDe(estampie)).toBe('6/8');
    expect(signatureDe(CATALOGUE_PARTITIONS.menu)).toBe('4/4');
    expect(estampie.gamme).toBe('G mixolydien');
    expect(estampie.mesures).toHaveLength(36);

    const tl = construireTimeline(estampie, 1);
    expect(tl.dureeMesureSec).toBeCloseTo((6 * 60) / 168, 9);
    expect(tl.dureeTotaleSec).toBeCloseTo((36 * 6 * 60) / 168, 6);

    // Assise = bourdon uniquement : 2 notes d'accord tenues par mesure (tonique + quinte),
    // jamais d'arpège ni d'accord complet.
    for (let i = 0; i < estampie.mesures.length; i++) {
      const accords = tl.evenements.filter((e) => e.mesureIndex === i && e.voix === 'accord');
      expect(accords).toHaveLength(2);
      for (const accord of accords) {
        expect(accord.timbre).toBe('nappe');
        expect(accord.dureeSec).toBeCloseTo(tl.dureeMesureSec, 9);
      }
      // Deux frappes de peau par mesure : temps 0 et 3.
      const peaux = tl.evenements.filter((e) => e.mesureIndex === i && e.voix === 'percussion' && e.coup === 'grave');
      expect(peaux.map((p) => p.tempsDansMesure)).toEqual([0, 3]);
      expect(estampie.mesures[i]!.accompagnement).toBe('bourdon');
    }
    // Forme ouvert/clos : luth (16 mes.) → flûte (16 mes.) → retour du luth (4 mes.).
    const timbres = estampie.mesures.map((m) => m.timbre);
    expect(timbres.slice(0, 16).every((t) => t === 'pince')).toBe(true);
    expect(timbres.slice(16, 32).every((t) => t === 'flute')).toBe(true);
    expect(timbres.slice(32).every((t) => t === 'pince')).toBe(true);
    // Progressions annoncées : G – F – C – G (danse), Em – Dm – C – G (refrain).
    expect(estampie.mesures.slice(0, 4).map((m) => m.accord)).toEqual(['G', 'F', 'C', 'G']);
    expect(estampie.mesures.slice(16, 20).map((m) => m.accord)).toEqual(['Em', 'Dm', 'C', 'G']);
  });

  it('USINE À VAPEUR : 4/4 à 92 (32 mesures, 83 s), ostinato brisé sur chaque mesure, peau sur chaque temps sauf la respiration finale', () => {
    const usine = CATALOGUE_PARTITIONS.industrielle;
    expect(signatureDe(usine)).toBe('4/4');
    expect(usine.gamme).toBe('B mineur');
    expect(usine.mesures).toHaveLength(32);

    const tl = construireTimeline(usine, 1);
    expect(tl.dureeMesureSec).toBeCloseTo((4 * 60) / 92, 9);
    expect(tl.dureeTotaleSec).toBeCloseTo((32 * 4 * 60) / 92, 6);

    for (let i = 0; i < usine.mesures.length; i++) {
      // Ostinato mécanique : 8 notes d'accord pincées par mesure, une par croche.
      const ostinato = tl.evenements.filter((e) => e.mesureIndex === i && e.voix === 'accord');
      expect(ostinato).toHaveLength(8);
      ostinato.forEach((note, k) => {
        expect(note.timbre).toBe('pince');
        expect(note.debutSec).toBeCloseTo(tl.mesuresDebutSec[i]! + (k * tl.dureeMesureSec) / 8, 9);
      });
      // Peau sourde sur chacun des 4 temps, sauf les 4 dernières mesures (respiration).
      const percussions = tl.evenements.filter((e) => e.mesureIndex === i && e.voix === 'percussion');
      const peaux = percussions.filter((e) => e.coup === 'grave');
      if (i < 28) expect(peaux.map((p) => p.tempsDansMesure)).toEqual([0, 1, 2, 3]);
      else expect(percussions).toEqual([]);
    }
    // Forme : flûte (8) → luth (8) → flûte (16) ; levée vers D – Em – F#m au milieu.
    const timbres = usine.mesures.map((m) => m.timbre);
    expect(timbres.slice(0, 8).every((t) => t === 'flute')).toBe(true);
    expect(timbres.slice(8, 16).every((t) => t === 'pince')).toBe(true);
    expect(timbres.slice(16).every((t) => t === 'flute')).toBe(true);
    expect(usine.mesures.slice(0, 4).map((m) => m.accord)).toEqual(['Bm', 'G', 'A', 'Bm']);
    expect(usine.mesures.slice(8, 12).map((m) => m.accord)).toEqual(['D', 'Em', 'F#m', 'Bm']);
    // La boucle revient par la dominante (A) vers la tonique (Bm).
    expect(usine.mesures[31]!.accord).toBe('A');
    expect(usine.mesures[0]!.accord).toBe('Bm');
  });

  it('ÂGE DES ÉTOILES : 4/4 à 100 (36 mesures, 86 s), nappes amples sans ostinato, forme A-B-A\'-C-Retour avec climax fanfare en C', () => {
    const moderne = CATALOGUE_PARTITIONS.moderne;
    const usine = CATALOGUE_PARTITIONS.industrielle;
    expect(moderne.titre).toBe('Ère moderne — Âge des Étoiles');
    expect(signatureDe(moderne)).toBe('4/4');
    expect(moderne.tempo).toBe(100);
    expect(moderne.gamme).toBe('E mineur');
    expect(moderne.mesures).toHaveLength(36);

    const tl = construireTimeline(moderne, 1);
    expect(tl.dureeMesureSec).toBeCloseTo((4 * 60) / 100, 9);
    expect(tl.dureeTotaleSec).toBeCloseTo((36 * 4 * 60) / 100, 6);

    // Boucle sans couture sur 2 cycles (ni gap ni chevauchement).
    const pas = 0.05;
    const fin = tl.dureeTotaleSec * 2;
    const collectes = [];
    for (let t = 0; t < fin; t += pas) {
      collectes.push(...extraireFenetreBoucle(tl, t, Math.min(fin, t + pas), true));
    }
    expect(collectes).toHaveLength(tl.evenements.length * 2);

    // Assise = nappes amples uniquement (aucun ostinato mécanique « arpege »).
    for (let i = 0; i < moderne.mesures.length; i++) {
      expect(moderne.mesures[i]!.accompagnement).toBe('nappe');
      const accords = tl.evenements.filter((e) => e.mesureIndex === i && e.voix === 'accord');
      expect(accords.length).toBeGreaterThanOrEqual(3);
      for (const accord of accords) {
        expect(accord.timbre).toBe('nappe');
        expect(accord.dureeSec).toBeCloseTo(tl.dureeMesureSec, 9);
      }
    }

    // Forme A (8) → B (8) → A' (8) → C (Fanfare) (8) → Retour (4).
    const sections = moderne.mesures.map((m) => m.section);
    expect(sections.slice(0, 8).every((s) => s === 'A')).toBe(true);
    expect(sections.slice(8, 16).every((s) => s === 'B')).toBe(true);
    expect(sections.slice(16, 24).every((s) => s === "A'")).toBe(true);
    expect(sections.slice(24, 32).every((s) => s === 'C (Fanfare)')).toBe(true);
    expect(sections.slice(32).every((s) => s === 'Retour')).toBe(true);

    // Timbres : flûte sur A, pincé aérien sur B, retour flûte sur A', climax C et Retour.
    const timbres = moderne.mesures.map((m) => m.timbre);
    expect(timbres.slice(0, 8).every((t) => t === 'flute')).toBe(true);
    expect(timbres.slice(8, 16).every((t) => t === 'pince')).toBe(true);
    expect(timbres.slice(16).every((t) => t === 'flute')).toBe(true);

    // Ouverture harmonique : démarre en mineur voisin (Em → Bm7), s'ouvre en majeur (G → D) sur B et C.
    expect(moderne.mesures.slice(0, 4).map((m) => m.accord)).toEqual(['Em', 'Bm7', 'Cmaj7', 'D']);
    expect(moderne.mesures.slice(8, 12).map((m) => m.accord)).toEqual(['G', 'D', 'Em7', 'Cmaj7']);
    expect(moderne.mesures.slice(24, 28).map((m) => m.accord)).toEqual(['G', 'D', 'Em', 'Cmaj7']);

    // Climax identifiable sur C (m. 25-32) : sommet mélodique (A5) + vélocité moyenne > A et Retour.
    const maxMidiTranche = (deb: number, finIdx: number) =>
      Math.max(
        ...moderne.mesures
          .slice(deb, finIdx)
          .flatMap((m) => m.motif.filter((n) => n.pitch !== 'R').map((n) => pitchVersMidi(n.pitch))),
      );
    const velMoyTranche = (deb: number, finIdx: number) => {
      const notes = moderne.mesures.slice(deb, finIdx).flatMap((m) => m.motif.filter((n) => n.pitch !== 'R'));
      return notes.reduce((s, n) => s + n.vel, 0) / notes.length;
    };
    expect(maxMidiTranche(24, 32)).toBe(pitchVersMidi('A5'));
    expect(maxMidiTranche(24, 32)).toBeGreaterThan(maxMidiTranche(0, 8));
    expect(maxMidiTranche(24, 32)).toBeGreaterThan(maxMidiTranche(32, 36));
    expect(velMoyTranche(24, 32)).toBeGreaterThan(velMoyTranche(0, 8));
    expect(velMoyTranche(24, 32)).toBeGreaterThan(velMoyTranche(32, 36));

    // Percussion timbale + cymbale (aigu) plus présente que dans « Usine à vapeur ».
    const percuModerne = tl.evenements.filter((e) => e.voix === 'percussion');
    const percuUsine = construireTimeline(usine, 1).evenements.filter((e) => e.voix === 'percussion');
    const timbalesModerne = percuModerne.filter((e) => e.coup === 'timbale');
    const timbalesUsine = percuUsine.filter((e) => e.coup === 'timbale');
    expect(timbalesModerne.length).toBeGreaterThan(timbalesUsine.length);
    const maxAiguModerne = Math.max(...percuModerne.filter((e) => e.coup === 'aigu').map((e) => e.vel));
    const maxAiguUsine = Math.max(...percuUsine.filter((e) => e.coup === 'aigu').map((e) => e.vel));
    expect(maxAiguModerne).toBeGreaterThan(maxAiguUsine);

    // Cadence finale vers le début : Bm7 avec respiration finale (R) qui revient sur Em.
    expect(moderne.mesures[35]!.accord).toBe('Bm7');
    expect(moderne.mesures[35]!.motif.at(-1)?.pitch).toBe('R');
    expect(moderne.mesures[0]!.accord).toBe('Em');
  });
});

describe('LABO-MUSIQUE — lecteur hors AudioContext + montage & câblage UI', () => {
  it('LecteurMusique se monte, change de thème/tempo/volume et se détruit sans erreur hors AudioContext', async () => {
    const lecteur = creerLecteurMusique('menu');
    expect(lecteur.etat().themeId).toBe('menu');
    expect(lecteur.etat().enLecture).toBe(false);
    expect(lecteur.etat().etatAudio).toBe('indisponible');

    lecteur.setVolume(1.5);
    expect(lecteur.etat().volume).toBe(1);
    lecteur.setVolume(-0.2);
    expect(lecteur.etat().volume).toBe(0);

    lecteur.setTempoFacteur(1.25);
    expect(lecteur.etat().facteurTempo).toBe(1.25);

    await lecteur.setTheme('ancienne');
    expect(lecteur.etat().themeId).toBe('ancienne');

    lecteur.setBoucle(false);
    expect(lecteur.etat().boucle).toBe(false);

    // play() sans AudioContext ne lève pas d'exception et reste proprement à l'arrêt.
    await expect(lecteur.play()).resolves.toBeUndefined();
    expect(lecteur.etat().enLecture).toBe(false);

    lecteur.destroy();
  });

  it('LaboMusique.svelte compile sans erreur Svelte et respecte le câblage #/labo-musique', () => {
    const cheminLabo = resolve(import.meta.dirname, '../src/pages/LaboMusique.svelte');
    const srcLabo = readFileSync(cheminLabo, 'utf-8');
    const resultat = compile(srcLabo, { filename: 'LaboMusique.svelte', generate: 'client' });
    expect(resultat.js.code.length).toBeGreaterThan(100);

    // Contrôles requis (D5) et zéro style global html/body.
    expect(srcLabo).toContain('Volume musique');
    expect(srcLabo).toContain('×0,75');
    expect(srcLabo).toContain('×1,25');
    expect(srcLabo).toContain('Cliquer pour activer le son');
    // La signature s'affiche via signatureDe (6/8 pour l'estampie, plus de « /4 » en dur).
    expect(srcLabo).toContain('signatureDe(');
    expect(srcLabo).not.toContain('tempsParMesure}/4');
    // Le sélecteur loge les 5 thèmes (menu + 4 ères) sur une rangée en largeur normale.
    expect(srcLabo).toContain('repeat(5, minmax(0, 1fr))');
    expect(srcLabo).not.toMatch(/:global\(\s*(html|body)[,\s)]/);

    // Câblage App.svelte : route #/labo-musique avant le garde-fou de session.
    const srcApp = readFileSync(resolve(import.meta.dirname, '../src/App.svelte'), 'utf-8');
    expect(srcApp).toContain("hash === '/labo-musique'");
    expect(srcApp).toContain('<LaboMusique />');
    const idxLabo = srcApp.indexOf("route.page === 'labo-musique'");
    const idxSession = srcApp.indexOf('$session === undefined');
    expect(idxLabo).toBeGreaterThan(-1);
    expect(idxLabo).toBeLessThan(idxSession);
  });
});
