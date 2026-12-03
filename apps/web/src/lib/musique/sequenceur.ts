/**
 * LABO-MUSIQUE — séquenceur PUR (aucun AudioContext, aucun DOM).
 * Miroir de l'architecture FSM de FLUIDITE-SELECTION : des fonctions pures
 * calculent fréquences, gammes, accords, timeline et fenêtres de boucle ;
 * la façade mince (lecteur.ts) émet via Web Audio.
 */
import type {
  CataloguePartitions,
  CoupPercussion,
  EvenementPlanifie,
  MesurePartition,
  ModeAccompagnement,
  PartitionTheme,
  PositionLecture,
  ThemeId,
  TimelineTheme,
} from './types.js';

/** Format des hauteurs scientifiques : C4, F#5, Bb3… */
const PITCH_RE = /^([A-G])([#b]?)(-?\d)$/;

/** Demi-tons depuis C (0..11). */
const DEMI_TONS_DEPUIS_C: Record<string, number> = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};

/** Noms chromatiques canoniques (notation dièse). */
const NOMS_CHROMATIQUES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/** Formules d'intervalle des modes/gammes supportés (demi-tons depuis la tonique). */
export const MODES: Record<string, readonly number[]> = {
  majeur: [0, 2, 4, 5, 7, 9, 11],
  mineur: [0, 2, 3, 5, 7, 8, 10],
  eolien: [0, 2, 3, 5, 7, 8, 10],
  dorien: [0, 2, 3, 5, 7, 9, 10],
  mixolydien: [0, 2, 4, 5, 7, 9, 10],
  lydien: [0, 2, 4, 6, 7, 9, 11],
  phrygien: [0, 1, 3, 5, 7, 8, 10],
};

/** Convertit un pitch scientifique ("D4", "F#5", "Bb3") en numéro MIDI (C4 = 60, A4 = 69). */
export function pitchVersMidi(pitch: string): number {
  const m = PITCH_RE.exec(pitch.trim());
  if (!m) throw new Error(`pitch invalide : « ${pitch} » (format attendu D4, F#5…)`);
  const nom = m[1]!;
  const alter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const octave = Number(m[3]);
  return 12 * (octave + 1) + DEMI_TONS_DEPUIS_C[nom]! + alter;
}

/** Convertit un numéro MIDI en nom scientifique canonique (notation dièse). */
export function midiVersPitch(midi: number): string {
  const arrondi = Math.round(midi);
  const classe = ((arrondi % 12) + 12) % 12;
  const octave = Math.floor(arrondi / 12) - 1;
  return `${NOMS_CHROMATIQUES[classe]}${octave}`;
}

/** Convertit un numéro MIDI en fréquence en Hz (A4 = 440 Hz). */
export function midiVersFrequence(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Convertit un pitch scientifique ("A4") en fréquence en Hz (440). */
export function versFrequence(pitch: string): number {
  return midiVersFrequence(pitchVersMidi(pitch));
}

/** Classe de hauteur modulo 12 (0 = C, 2 = D, …, 11 = B). */
export function classeDeHauteur(pitch: string): number {
  const midi = pitchVersMidi(pitch);
  return ((midi % 12) + 12) % 12;
}

/** Parse « D dorien » / « A mineur » / « D majeur » → tonique (classe 0..11) + mode. */
export function parseGamme(gamme: string): { tonique: string; classeTonique: number; mode: string } {
  const m = /^([A-G])([#b]?)\s+([a-z]+)$/i.exec(gamme.trim());
  if (!m) throw new Error(`gamme invalide : « ${gamme} »`);
  const mode = m[3]!.toLowerCase();
  if (!MODES[mode]) throw new Error(`mode inconnu : « ${mode} » dans « ${gamme} »`);
  const nom = m[1]!.toUpperCase();
  const alter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const classeTonique = ((DEMI_TONS_DEPUIS_C[nom]! + alter) % 12 + 12) % 12;
  return { tonique: `${nom}${m[2] ?? ''}`, classeTonique, mode };
}

/** Ensemble des classes de hauteurs (0..11) autorisées par une gamme déclarée. */
export function classesDeGamme(gamme: string): Set<number> {
  const { classeTonique, mode } = parseGamme(gamme);
  const out = new Set<number>();
  for (const demi of MODES[mode]!) {
    out.add((classeTonique + demi) % 12);
  }
  return out;
}

/**
 * Voicing ouvert musical pour un symbole d'accord (« D », « Bm », « F#m », « Dm », « C », « G »…).
 * Place la fondamentale dans un registre grave-médium chaleureux (MIDI 45..56 = A2..G#3)
 * et répartit quinte + tierce (voicing ouvert) pour un rendu de nappe clair sans boue.
 */
export function notesAccord(symbole: string): string[] {
  const m = /^([A-G])([#b]?)(m|dim|sus2|sus4|5)?(maj7|7)?$/.exec(symbole.trim());
  if (!m) throw new Error(`accord invalide : « ${symbole} »`);
  const lettre = m[1]!;
  const alter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const qual = m[3] ?? '';
  const sept = m[4] ?? '';

  const classeFond = ((DEMI_TONS_DEPUIS_C[lettre]! + alter) % 12 + 12) % 12;
  // Fondamentale centrée dans [45 (A2), 56 (G#3)] pour un registre grave équilibré.
  let baseMidi = 48 + classeFond; // C3 = 48
  if (baseMidi > 56) baseMidi -= 12;
  if (baseMidi < 45) baseMidi += 12;

  let intervalles: number[];
  if (qual === '5') {
    intervalles = [0, 7, 12];
  } else if (qual === 'm') {
    // Voicing ouvert : fondamentale, quinte, tierce à l'octave supérieure.
    intervalles = [0, 7, 15];
  } else if (qual === 'dim') {
    intervalles = [0, 6, 15];
  } else if (qual === 'sus2') {
    intervalles = [0, 7, 14];
  } else if (qual === 'sus4') {
    intervalles = [0, 7, 17];
  } else {
    // Accord majeur en voicing ouvert : fondamentale, quinte, tierce + 12.
    intervalles = [0, 7, 16];
  }

  if (sept === '7') intervalles.push(10);
  else if (sept === 'maj7') intervalles.push(11);

  return intervalles.map((demi) => midiVersPitch(baseMidi + demi));
}

/** Borne un gain utilisateur dans [0, 1] (NaN/Infinity → 0). */
export function bornerGain(valeur: number): number {
  if (!Number.isFinite(valeur)) return 0;
  if (valeur <= 0) return 0;
  if (valeur >= 1) return 1;
  return valeur;
}

/** Borne et normalise le facteur de tempo (> 0, par défaut 1). */
export function normaliserFacteurTempo(facteur: number): number {
  if (!Number.isFinite(facteur) || facteur <= 0) return 1;
  return Math.min(2, Math.max(0.25, facteur));
}

/** Liste plate des pitches du motif d'une partition (hors silences "R"). */
export function pitchesDePartition(theme: PartitionTheme): string[] {
  const out: string[] = [];
  for (const mes of theme.mesures) {
    for (const n of mes.motif) {
      if (n.pitch !== 'R') out.push(n.pitch);
    }
  }
  return out;
}

/** Retourne les pitches (motif et accords) hors de la gamme déclarée du thème. */
export function pitchesHorsGamme(theme: PartitionTheme): string[] {
  const autorises = classesDeGamme(theme.gamme);
  const hors = new Set<string>();
  for (const mes of theme.mesures) {
    for (const n of mes.motif) {
      if (n.pitch === 'R') continue;
      if (!autorises.has(classeDeHauteur(n.pitch))) hors.add(n.pitch);
    }
    for (const pAccord of notesAccord(mes.accord)) {
      if (!autorises.has(classeDeHauteur(pAccord))) hors.add(pAccord);
    }
  }
  return [...hors].sort();
}

/** Signature rythmique affichable (« 4/4 », « 3/4 », « 6/8 »). */
export function signatureDe(theme: Pick<PartitionTheme, 'tempsParMesure' | 'denominateur'>): string {
  return `${theme.tempsParMesure}/${theme.denominateur ?? 4}`;
}

const DEFAULT_VEL_ACCORD = 0.28;

const FREQUENCES_PERCUSSION: Record<CoupPercussion['coup'], number> = {
  grave: 92,
  aigu: 310,
  timbale: 146.83, // D3
};

/**
 * Construit la timeline déterministe d'un thème pour UN cycle complet,
 * mise à l'échelle par `facteurTempo` (×0.75, ×1, ×1.25).
 * Les durées sont cumulées exactement sur `nbMesures * tempsParMesure` temps :
 * zéro trou ni décalage au raccord de boucle.
 */
export function construireTimeline(theme: PartitionTheme, facteurTempo = 1): TimelineTheme {
  const f = normaliserFacteurTempo(facteurTempo);
  const tempoEffectif = theme.tempo * f;
  const secParTemps = 60 / tempoEffectif;
  const dureeMesureSec = secParTemps * theme.tempsParMesure;
  const evenements: EvenementPlanifie[] = [];
  const mesuresDebutSec: number[] = [];

  theme.mesures.forEach((mesure, mesureIndex) => {
    const debutMesureSec = mesureIndex * dureeMesureSec;
    mesuresDebutSec.push(debutMesureSec);
    schedulerMotif(mesure, mesureIndex, debutMesureSec, theme.tempsParMesure, secParTemps, evenements);
    schedulerAccord(mesure, mesureIndex, debutMesureSec, dureeMesureSec, secParTemps, evenements);
    for (const coup of mesure.percussion ?? []) {
      const tDansMesure = Math.max(0, Math.min(theme.tempsParMesure - 0.01, coup.temps));
      evenements.push({
        debutSec: debutMesureSec + tDansMesure * secParTemps,
        dureeSec: Math.max(0.05, coup.duree * secParTemps),
        mesureIndex,
        tempsDansMesure: tDansMesure,
        timbre: 'percussion',
        frequence: FREQUENCES_PERCUSSION[coup.coup] ?? 140,
        vel: bornerGain(coup.vel),
        pitch: coup.coup,
        voix: 'percussion',
        coup: coup.coup,
      });
    }
  });

  evenements.sort((a, b) => a.debutSec - b.debutSec || a.voix.localeCompare(b.voix) || a.frequence - b.frequence);
  const nbMesures = theme.mesures.length;
  return {
    evenements,
    dureeTotaleSec: nbMesures * dureeMesureSec,
    mesuresDebutSec,
    dureeMesureSec,
    tempsParMesure: theme.tempsParMesure,
    nbMesures,
  };
}

function schedulerMotif(
  mesure: MesurePartition,
  mesureIndex: number,
  debutMesureSec: number,
  tempsParMesure: number,
  secParTemps: number,
  out: EvenementPlanifie[],
): void {
  let curseur = 0;
  for (const note of mesure.motif) {
    const dureeBeats = Math.max(note.duree, 0.01);
    if (curseur >= tempsParMesure) break;
    const dureeBornee = Math.min(dureeBeats, tempsParMesure - curseur);
    const debutSec = debutMesureSec + curseur * secParTemps;
    const dureeSec = dureeBornee * secParTemps;
    if (note.pitch !== 'R') {
      out.push({
        debutSec,
        dureeSec,
        mesureIndex,
        tempsDansMesure: curseur,
        timbre: mesure.timbre,
        frequence: versFrequence(note.pitch),
        vel: bornerGain(note.vel),
        pitch: note.pitch,
        voix: 'motif',
      });
    }
    curseur += dureeBeats;
  }
}

function schedulerAccord(
  mesure: MesurePartition,
  mesureIndex: number,
  debutMesureSec: number,
  dureeMesureSec: number,
  secParTemps: number,
  out: EvenementPlanifie[],
): void {
  const mode: ModeAccompagnement = mesure.accompagnement ?? 'nappe';
  const vel = bornerGain(mesure.velAccord ?? DEFAULT_VEL_ACCORD);
  if (mode === 'silence' || vel <= 0) return;
  const notes = notesAccord(mesure.accord);

  if (mode === 'nappe') {
    for (const p of notes) {
      out.push({
        debutSec: debutMesureSec,
        dureeSec: dureeMesureSec,
        mesureIndex,
        tempsDansMesure: 0,
        timbre: 'nappe',
        frequence: versFrequence(p),
        vel,
        pitch: p,
        voix: 'accord',
      });
    }
    return;
  }

  if (mode === 'bourdon') {
    // Fondamentale + quinte tenues sur toute la mesure (couleur modale antique).
    const pedale = [notes[0]!, notes[1]!];
    for (const p of pedale) {
      out.push({
        debutSec: debutMesureSec,
        dureeSec: dureeMesureSec,
        mesureIndex,
        tempsDansMesure: 0,
        timbre: 'nappe',
        frequence: versFrequence(p),
        vel: vel * 0.9,
        pitch: p,
        voix: 'accord',
      });
    }
    return;
  }

  // Arpège doux (luth / harpe) réparti régulièrement sur la mesure.
  const nbTemps = Math.max(1, Math.round(dureeMesureSec / secParTemps));
  const nbPas = nbTemps * 2;
  const pasSec = dureeMesureSec / nbPas;
  const motifIndices = nbTemps === 3 ? [0, 1, 2, 1, 2, 1] : [0, 1, 2, 1, 0, 2, 1, 2];
  for (let k = 0; k < nbPas; k++) {
    const idx = motifIndices[k % motifIndices.length]!;
    const p = notes[idx % notes.length]!;
    out.push({
      debutSec: debutMesureSec + k * pasSec,
      dureeSec: pasSec * 1.75,
      mesureIndex,
      tempsDansMesure: (k * pasSec) / secParTemps,
      timbre: 'pince',
      frequence: versFrequence(p),
      vel: vel * (k === 0 ? 1.0 : 0.78),
      pitch: p,
      voix: 'accord',
    });
  }
}

export interface EvenementPlanifieAbsolu extends EvenementPlanifie {
  /** Instant absolu depuis le début de la lecture (secondes). */
  absoluSec: number;
  /** Numéro de cycle (0 = premier passage, 1 = première boucle, …). */
  cycle: number;
}

/**
 * Extrait tous les événements tombant dans la fenêtre semi-ouverte [debutSec, finSec)
 * en gérant le bouclage sans gap ni chevauchement (même lorsqu'une fenêtre
 * chevauche la frontière entre deux cycles).
 */
export function extraireFenetreBoucle(
  timeline: TimelineTheme,
  debutSec: number,
  finSec: number,
  boucle: boolean,
): EvenementPlanifieAbsolu[] {
  if (timeline.dureeTotaleSec <= 0 || finSec <= debutSec) return [];
  const debutClampe = Math.max(0, debutSec);
  const finClampee = boucle ? finSec : Math.min(finSec, timeline.dureeTotaleSec);
  if (finClampee <= debutClampe) return [];

  const cycleDebut = Math.floor(debutClampe / timeline.dureeTotaleSec);
  const cycleFin = boucle
    ? Math.floor((finClampee - 1e-12) / timeline.dureeTotaleSec)
    : 0;

  const out: EvenementPlanifieAbsolu[] = [];
  for (let cycle = cycleDebut; cycle <= cycleFin; cycle++) {
    const decalage = cycle * timeline.dureeTotaleSec;
    for (const ev of timeline.evenements) {
      const absoluSec = decalage + ev.debutSec;
      if (absoluSec >= debutClampe && absoluSec < finClampee) {
        out.push({ ...ev, absoluSec, cycle });
      }
    }
  }
  out.sort((a, b) => a.absoluSec - b.absoluSec || a.voix.localeCompare(b.voix) || a.frequence - b.frequence);
  return out;
}

/**
 * Position musicale pure à un instant `tempsAbsoluSec` depuis le début de lecture.
 */
export function positionDe(
  tempsAbsoluSec: number,
  dureeTotaleSec: number,
  dureeMesureSec: number,
  tempsParMesure: number,
  enBoucle: boolean,
): PositionLecture {
  if (dureeTotaleSec <= 0 || dureeMesureSec <= 0) {
    return {
      mesureIndex: 0,
      tempsDansMesure: 0,
      tempsIndex: 0,
      tempsDansCycleSec: 0,
      dureeTotaleSec: Math.max(0, dureeTotaleSec),
      progression: 0,
      cycle: 0,
      termine: true,
    };
  }
  const t = Math.max(0, tempsAbsoluSec);
  const nbMesures = Math.max(1, Math.round(dureeTotaleSec / dureeMesureSec));

  if (!enBoucle && t >= dureeTotaleSec) {
    return {
      mesureIndex: nbMesures - 1,
      tempsDansMesure: dureeMesureSec,
      tempsIndex: Math.max(0, tempsParMesure - 1),
      tempsDansCycleSec: dureeTotaleSec,
      dureeTotaleSec,
      progression: 1,
      cycle: 0,
      termine: true,
    };
  }

  const cycle = enBoucle ? Math.floor(t / dureeTotaleSec) : 0;
  const tempsDansCycleSec = t - cycle * dureeTotaleSec;
  const mesureIndex = Math.min(Math.floor(tempsDansCycleSec / dureeMesureSec), nbMesures - 1);
  const tempsDansMesure = Math.max(0, tempsDansCycleSec - mesureIndex * dureeMesureSec);
  const secParTemps = dureeMesureSec / tempsParMesure;
  const tempsIndex = Math.min(tempsParMesure - 1, Math.floor(tempsDansMesure / secParTemps));

  return {
    mesureIndex,
    tempsDansMesure,
    tempsIndex,
    tempsDansCycleSec,
    dureeTotaleSec,
    progression: Math.min(1, tempsDansCycleSec / dureeTotaleSec),
    cycle,
    termine: false,
  };
}

/** Valide l'intégrité d'une partition et retourne la liste des anomalies (vide = valide). */
export function validerPartition(themeId: string, theme: PartitionTheme): string[] {
  const erreurs: string[] = [];
  if (!theme.titre?.trim()) erreurs.push(`${themeId}: titre manquant`);
  if (!Number.isFinite(theme.tempo) || theme.tempo < 40 || theme.tempo > 200) {
    erreurs.push(`${themeId}: tempo hors plage (${theme.tempo})`);
  }
  if (!Number.isInteger(theme.tempsParMesure) || theme.tempsParMesure < 2 || theme.tempsParMesure > 7) {
    erreurs.push(`${themeId}: tempsParMesure invalide (${theme.tempsParMesure})`);
  }
  if (theme.denominateur !== undefined && ![2, 4, 8].includes(theme.denominateur)) {
    erreurs.push(`${themeId}: denominateur invalide (${theme.denominateur})`);
  }
  if (!Number.isFinite(theme.gainTheme) || theme.gainTheme <= 0 || theme.gainTheme > 1) {
    erreurs.push(`${themeId}: gainTheme hors (0, 1] (${theme.gainTheme})`);
  }
  let gammeValide = false;
  try {
    classesDeGamme(theme.gamme);
    gammeValide = true;
  } catch (e) {
    erreurs.push(`${themeId}: ${(e as Error).message}`);
  }
  if (!Array.isArray(theme.mesures) || theme.mesures.length === 0) {
    erreurs.push(`${themeId}: aucune mesure`);
    return erreurs;
  }
  theme.mesures.forEach((mes, i) => {
    if (!mes.accord) erreurs.push(`${themeId} m.${i + 1}: accord manquant`);
    else {
      try {
        notesAccord(mes.accord);
      } catch (e) {
        erreurs.push(`${themeId} m.${i + 1}: ${(e as Error).message}`);
      }
    }
    if (!Array.isArray(mes.motif) || mes.motif.length === 0) {
      erreurs.push(`${themeId} m.${i + 1}: motif vide`);
    } else {
      let somme = 0;
      for (const n of mes.motif) {
        if (!Number.isFinite(n.duree) || n.duree <= 0) {
          erreurs.push(`${themeId} m.${i + 1}: durée invalide (${n.duree})`);
        }
        somme += n.duree;
        if (!Number.isFinite(n.vel) || n.vel < 0 || n.vel > 1) {
          erreurs.push(`${themeId} m.${i + 1}: vélocité hors [0,1] (${n.vel})`);
        }
        if (n.pitch !== 'R') {
          try {
            pitchVersMidi(n.pitch);
          } catch (e) {
            erreurs.push(`${themeId} m.${i + 1}: ${(e as Error).message}`);
          }
        }
      }
      if (Math.abs(somme - theme.tempsParMesure) > 1e-6) {
        erreurs.push(`${themeId} m.${i + 1}: somme des durées ${somme} != ${theme.tempsParMesure}`);
      }
    }
  });
  if (gammeValide) {
    const hors = pitchesHorsGamme(theme);
    if (hors.length > 0) {
      erreurs.push(`${themeId}: pitches hors gamme ${theme.gamme} : ${hors.join(', ')}`);
    }
  }
  return erreurs;
}

export type { CataloguePartitions, EvenementPlanifie, PartitionTheme, ThemeId, TimelineTheme };
