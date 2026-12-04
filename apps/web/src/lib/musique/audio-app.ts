/**
 * AUDIO-2A — service socle « musique d'accueil » : singleton au niveau app
 * au-dessus du lecteur du labo (lecteur.ts réutilisé TEL QUEL — zéro modif).
 *
 * Décisions HANDOFF-AUDIO-2A :
 * - D1 : thème `menu` UNIQUEMENT aux écrans d'accueil (login/lobby/attente) ;
 *   rien en partie (2b) ;
 * - D2 : démarrage APRÈS le premier geste utilisateur (autoplay policy,
 *   miroir du bandeau du labo) ;
 * - D4 : volume + mute persistés en localStorage (`audio.reglages`), hors
 *   état moteur et hors serveur ;
 * - D5 : continuité — le thème ne se RESTART PAS en naviguant entre écrans
 *   d'accueil ; entrer en partie = fondu de sortie (prépare 2b) ;
 * - D6 : volume par défaut 60 %, mute par défaut NON.
 *
 * Architecture miroir du labo : la machine d'état est PURE et testable sans
 * AudioContext (lecteur et stockage injectables) ; le singleton de l'app ne
 * fait que câbler la façade réelle. Le fondu de sortie est obtenu SANS
 * modifier le lecteur : setVolume(0) (lissé par setTargetAtTime côté lecteur)
 * puis stop() après la durée du fondu.
 */
import { creerLecteurMusique } from './lecteur.js';
import type { EtatLecteur } from './types.js';

export const CLE_REGLAGES_AUDIO = 'audio.reglages';
export const VOLUME_DEFAUT = 0.6;
const DUREE_FONDU_MS_DEFAUT = 1200;

export type EcranAudio = 'accueil' | 'partie';

export interface ReglagesAudio {
  volume: number;
  mute: boolean;
}

export interface EtatAppAudio {
  /** Un geste utilisateur a déverrouillé l'audio pendant cette session. */
  demarre: boolean;
  /** La musique d'accueil joue (ou est en train de s'éteindre en fondu). */
  enLecture: boolean;
  /** Fondu de sortie en cours (entrer en partie). */
  enFondu: boolean;
  /** Le son est coupé (réglage persistant). */
  mute: boolean;
  /** Volume musique dans [0, 1] (réglage persistant). */
  volume: number;
  /** Écran courant : 'accueil' (login/lobby/attente) ou 'partie'. */
  ecran: EcranAudio;
}

/** Stockage minimal injectable (miroir localStorage, testable sans navigateur). */
export interface StockageMinimal {
  getItem(cle: string): string | null;
  setItem(cle: string, valeur: string): void;
}

/** Lecteur minimal injectable (miroir de la surface utilisée de LecteurMusique). */
export interface LecteurMinimal {
  play(): Promise<void>;
  stop(): void;
  setVolume(valeur: number): void;
  etat(): EtatLecteur;
  destroy(): void;
}

/** Lecture persistée JSON-safe (repli sur les défauts D6 si corrompue). */
export function lireReglages(stockage: StockageMinimal | null): ReglagesAudio {
  const defauts: ReglagesAudio = { volume: VOLUME_DEFAUT, mute: false };
  if (!stockage) return defauts;
  try {
    const brut = stockage.getItem(CLE_REGLAGES_AUDIO);
    if (!brut) return defauts;
    const lu = JSON.parse(brut) as Partial<ReglagesAudio>;
    const volume =
      typeof lu.volume === 'number' && Number.isFinite(lu.volume)
        ? Math.min(1, Math.max(0, lu.volume))
        : defauts.volume;
    return { volume, mute: lu.mute === true };
  } catch {
    return defauts;
  }
}

function ecrireReglages(stockage: StockageMinimal | null, reglages: ReglagesAudio): void {
  if (!stockage) return;
  try {
    stockage.setItem(CLE_REGLAGES_AUDIO, JSON.stringify(reglages));
  } catch {
    // Quota indisponible / navigation privée : les réglages restent en mémoire.
  }
}

export interface OptionsServiceAudioApp {
  lecteur?: LecteurMinimal;
  stockage?: StockageMinimal | null;
  fonduMs?: number;
}

/**
 * Machine d'état PURE du socle audio (aucun AudioContext requis pour tester :
 * injecter un faux lecteur + un faux stockage).
 */
export function creerServiceAudioApp(options: OptionsServiceAudioApp = {}) {
  const stockage =
    options.stockage !== undefined
      ? options.stockage
      : typeof localStorage !== 'undefined'
        ? localStorage
        : null;
  const fonduMs = options.fonduMs ?? DUREE_FONDU_MS_DEFAUT;

  const initiaux = lireReglages(stockage);
  let lecteur: LecteurMinimal | null = options.lecteur ?? null;
  let demarre = false;
  let enLecture = false;
  let enFondu = false;
  let mute = initiaux.mute;
  let volume = initiaux.volume;
  let ecran: EcranAudio = 'accueil';
  let timerFondu: ReturnType<typeof setTimeout> | null = null;

  const auditeurs = new Set<(etat: EtatAppAudio) => void>();

  function etat(): EtatAppAudio {
    return { demarre, enLecture, enFondu, mute, volume, ecran };
  }

  function notifier(): void {
    const instant = etat();
    for (const fn of auditeurs) fn(instant);
  }

  function abonner(fn: (etat: EtatAppAudio) => void): () => void {
    auditeurs.add(fn);
    fn(etat());
    return () => {
      auditeurs.delete(fn);
    };
  }

  /** Lecteur réel créé paresseusement (jamais avant le premier geste). */
  function lecteurReel(): LecteurMinimal {
    if (!lecteur) lecteur = creerLecteurMusique('menu');
    return lecteur;
  }

  function jouer(): void {
    if (enLecture || enFondu) return;
    const l = lecteurReel();
    l.setVolume(volume); // D5 : reprend au volume persisté, jamais un restart volontaire.
    enLecture = true;
    void l.play();
    notifier();
  }

  function arreterLecture(): void {
    if (timerFondu !== null) {
      clearTimeout(timerFondu);
      timerFondu = null;
    }
    if (!enLecture && !enFondu) return;
    enLecture = false;
    enFondu = false;
    lecteur?.stop();
    notifier();
  }

  /**
   * D2 — premier geste utilisateur. Idempotent : les gestes suivants ne
   * RESTARTENT PAS la musique (D5, continuité entre écrans).
   */
  function demarrerApresGeste(): void {
    if (demarre) return; // Continuité : un seul démarrage par session.
    demarre = true;
    if (!mute && ecran === 'accueil') jouer();
    else notifier();
  }

  /** D4 — réglage volume (persisté, appliqué à chaud si en lecture). */
  function reglerVolume(valeur: number): void {
    const borne = Number.isFinite(valeur) ? Math.min(1, Math.max(0, valeur)) : VOLUME_DEFAUT;
    volume = borne;
    ecrireReglages(stockage, { volume, mute });
    if (enLecture && !enFondu) lecteur?.setVolume(borne);
    notifier();
  }

  /** D3 — bouton Mute (persiste). */
  function couper(): void {
    mute = true;
    ecrireReglages(stockage, { volume, mute });
    arreterLecture();
    notifier();
  }

  function demasquer(): void {
    if (!mute) return;
    mute = false;
    ecrireReglages(stockage, { volume, mute });
    if (demarre && ecran === 'accueil') jouer();
    else notifier();
  }

  /** D5 — fondu de sortie UNE SEULE FOIS en entrant en partie. */
  function fonduSortie(): void {
    if (!enLecture || enFondu) return;
    enFondu = true;
    notifier();
    // setVolume(0) est lissé par setTargetAtTime côté lecteur : fondu sans clic,
    // sans modifier lecteur.ts. Le stop vient après la durée du fondu.
    lecteur?.setVolume(0);
    timerFondu = setTimeout(() => {
      timerFondu = null;
      enLecture = false;
      enFondu = false;
      lecteur?.stop();
      lecteur?.setVolume(volume); // Restaure le volume persisté pour un retour accueil.
      notifier();
    }, fonduMs);
  }

  /** D5 — navigation : continuité entre écrans d'accueil, fondu en partie. */
  function entrerEcran(nouvel: EcranAudio): void {
    if (nouvel === ecran) return;
    ecran = nouvel;
    if (nouvel === 'partie') {
      fonduSortie();
    } else if (demarre && !mute && !enLecture && !enFondu) {
      // Retour accueil (ex. déconnexion) : reprise, PAS un redémarrage du thème.
      jouer();
    }
    notifier();
  }

  function detruire(): void {
    arreterLecture();
    auditeurs.clear();
  }

  return {
    etat,
    abonner,
    demarrerApresGeste,
    reglerVolume,
    couper,
    demasquer,
    fonduSortie,
    entrerEcran,
    detruire,
  };
}

export type ServiceAudioApp = ReturnType<typeof creerServiceAudioApp>;

// --- Singleton de l'app (D5 : un seul lecteur, une seule lecture continue) ---
// Création paresseuse pour ne rien instancier hors navigateur / hors usage.

let singleton: ServiceAudioApp | null = null;

export function obtenirServiceAudioApp(): ServiceAudioApp {
  singleton ??= creerServiceAudioApp();
  return singleton;
}
