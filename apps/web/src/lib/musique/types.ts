/**
 * LABO-MUSIQUE (tranche 1 du chapitre audio — D1..D7).
 * Types des partitions en données (partitions.json) et du moteur de lecture.
 */

/** Identifiants : le menu, puis une musique par ère du jeu (cf. `ERA_ORDER` de @game/rules). */
export type ThemeId = 'menu' | 'ancienne' | 'medievale' | 'industrielle' | 'moderne';

export type TimbreId = 'nappe' | 'pince' | 'flute' | 'percussion';

export type ModeAccompagnement = 'nappe' | 'bourdon' | 'arpege' | 'silence';

export type CoupPercussionType = 'grave' | 'aigu' | 'timbale';

export type FacteurTempo = 0.75 | 1 | 1.25;

export interface NoteMotif {
  /** Hauteur scientifique (ex. "D4", "F#5") ou "R" pour un silence. */
  pitch: string;
  /** Durée en temps (beats), > 0. */
  duree: number;
  /** Vélocité normalisée dans [0, 1]. */
  vel: number;
}

export interface CoupPercussion {
  /** Position dans la mesure en temps (0 = premier temps). */
  temps: number;
  /** Durée de résonance en temps. */
  duree: number;
  /** Vélocité dans [0, 1]. */
  vel: number;
  /** Type de peau / frappe synthétisée. */
  coup: CoupPercussionType;
}

export interface MesurePartition {
  /** Symbole d'accord lisible (ex. "D", "Bm", "Dm", "G"). */
  accord: string;
  /** Timbre principal qui joue le motif de cette mesure. */
  timbre: TimbreId;
  /** Suite de notes (ou silences "R") formant le motif de la mesure. */
  motif: NoteMotif[];
  /** Étiquette optionnelle de section musicale (ex. "Intro", "A", "B", "A'"). */
  section?: string;
  /** Mode d'accompagnement harmonique de l'accord (défaut : "nappe"). */
  accompagnement?: ModeAccompagnement;
  /** Vélocité de l'accompagnement harmonique (défaut : 0.32). */
  velAccord?: number;
  /** Motifs rythmiques de percussion douce optionnels sur la mesure. */
  percussion?: CoupPercussion[];
}

export interface PartitionTheme {
  /** Titre affiché dans le labo. */
  titre: string;
  /** Intention musicale courte (calibrage à l'oreille). */
  intention: string;
  /** Tempo nominal en battements par minute (BPM). */
  tempo: number;
  /** Gamme déclarée (ex. "D majeur", "D dorien", "A mineur"). */
  gamme: string;
  /** Nombre de temps par mesure (4 pour 4/4, 3 pour 3/4, 6 pour 6/8). */
  tempsParMesure: number;
  /** Unité des temps : 4 par défaut (x/4) ou 8 (x/8 — `tempo` est alors celui de la croche). */
  denominateur?: number;
  /** Gain relatif propre au thème dans (0, 1]. */
  gainTheme: number;
  /** Mesures ordonnées constituant la pièce bouclable. */
  mesures: MesurePartition[];
}

export type CataloguePartitions = Record<ThemeId, PartitionTheme>;

export interface EvenementPlanifie {
  /** Instant de déclenchement en secondes depuis le début du cycle. */
  debutSec: number;
  /** Durée en secondes. */
  dureeSec: number;
  /** Index de la mesure (0-based). */
  mesureIndex: number;
  /** Temps dans la mesure (0-based). */
  tempsDansMesure: number;
  /** Timbre Web Audio cible. */
  timbre: TimbreId;
  /** Fréquence en Hz (pour percussion, fréquence fondamentale de résonance). */
  frequence: number;
  /** Vélocité dans [0, 1]. */
  vel: number;
  /** Pitch source (ex. "D4") ou nom de coup percussion. */
  pitch: string;
  /** Voix logique (mélodie, accord, percussion). */
  voix: 'motif' | 'accord' | 'percussion';
  /** Type de frappe si timbre === 'percussion'. */
  coup?: CoupPercussionType;
}

export interface TimelineTheme {
  evenements: EvenementPlanifie[];
  dureeTotaleSec: number;
  mesuresDebutSec: number[];
  dureeMesureSec: number;
  tempsParMesure: number;
  nbMesures: number;
}

export interface PositionLecture {
  mesureIndex: number;
  tempsDansMesure: number;
  tempsIndex: number;
  tempsDansCycleSec: number;
  dureeTotaleSec: number;
  progression: number;
  cycle: number;
  termine: boolean;
}

export type EtatAudio = 'inactif' | 'pret' | 'indisponible';

export interface EtatLecteur {
  themeId: ThemeId;
  enLecture: boolean;
  boucle: boolean;
  volume: number;
  facteurTempo: FacteurTempo;
  etatAudio: EtatAudio;
  position: PositionLecture;
}
