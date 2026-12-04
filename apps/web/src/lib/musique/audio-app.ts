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
 * AUDIO-2B — musique par ère en partie (HANDOFF-AUDIO-2B) :
 * - D1 : l'ère suivie est celle de la NATION DU JOUEUR (état filtré), jamais
 *   celle d'un rival (fog canon) ;
 * - D2 : volume en partie = réglage × 0,70 (FACTEUR_VOLUME_PARTIE) ; le
 *   réglage curseur reste maître, le mute reste total ;
 * - D3 : table ère→thème data-driven (TABLE_ERE_VERS_THEME) ;
 * - D4 : changement d'ère = FONDU ENCHAÎNÉ (~2 s) sans coupure sèche ; même
 *   ère re-broadcastée = aucune action. Le lecteur ne sait pas enchaîner deux
 *   thèmes sans restart : le service fait jouer l'ancien et le nouveau sur
 *   DEUX instances de lecteur (fabrique injectable) et les croise par
 *   setVolume — zéro modif lecteur.ts / sequenceur.ts ;
 * - D5 : reprise d'une partie en cours = thème de l'ère ACTUELLE direct ;
 * - D6 : la salle d'attente reste sur le thème Menu ;
 * - D7 : fin de partie = fondu de sortie, retour accueil = Menu pleine
 *   réglage (le ×0,70 ne contamine pas le lobby).
 *
 * Architecture miroir du labo : la machine d'état est PURE et testable sans
 * AudioContext (lecteur et stockage injectables) ; le singleton de l'app ne
 * fait que câbler la façade réelle. Le fondu de sortie est obtenu SANS
 * modifier le lecteur : setVolume(0) (lissé par setTargetAtTime côté lecteur)
 * puis stop() après la durée du fondu.
 */
import { creerLecteurMusique } from './lecteur.js';
import type { EtatLecteur, ThemeId } from './types.js';

export const CLE_REGLAGES_AUDIO = 'audio.reglages';
export const VOLUME_DEFAUT = 0.6;
const DUREE_FONDU_MS_DEFAUT = 1200;

// AUDIO-2B
export const FACTEUR_VOLUME_PARTIE = 0.7;
const DUREE_FONDU_ENCHAINE_MS_DEFAUT = 2000;
const PAS_FONDU_ENCHAINE_MS = 100;

export type EcranAudio = 'accueil' | 'partie';

/** AUDIO-2B D1 — l'ère de la nation du joueur (miroir `TechEra` des règles, même nommage). */
export type EreJoueur = 'ancienne' | 'medievale' | 'industrielle' | 'moderne';

/** AUDIO-2B D3 — table ère→thème data-driven (renommer un thème = éditer ici). */
export const TABLE_ERE_VERS_THEME: Record<EreJoueur, ThemeId> = {
  ancienne: 'ancienne',
  medievale: 'medievale',
  industrielle: 'industrielle',
  moderne: 'moderne',
};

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
  /** AUDIO-2B : ère courante du joueur en partie (null hors partie). */
  ere: EreJoueur | null;
  /** AUDIO-2B : thème de partie en lecture (null si aucun). */
  themePartie: ThemeId | null;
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
  /** AUDIO-2B : fabrique des lecteurs de partie (injectable pour les tests). */
  creerLecteurPartie?: (theme: ThemeId) => LecteurMinimal;
  /** AUDIO-2B D4 : durée du fondu enchaîné entre ères. */
  fonduEnchaineMs?: number;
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
  const fonduEnchaineMs = options.fonduEnchaineMs ?? DUREE_FONDU_ENCHAINE_MS_DEFAUT;
  const fabriquePartie = options.creerLecteurPartie ?? ((theme: ThemeId) => creerLecteurMusique(theme));

  const initiaux = lireReglages(stockage);
  let lecteur: LecteurMinimal | null = options.lecteur ?? null;
  let demarre = false;
  let enLecture = false;
  let enFondu = false;
  let mute = initiaux.mute;
  let volume = initiaux.volume;
  let ecran: EcranAudio = 'accueil';
  let timerFondu: ReturnType<typeof setTimeout> | null = null;
  // AUDIO-2B : lecteur de partie courant (une instance par thème, croisées au
  // changement d'ère — D4), ère courante et timers des rampes de fondu.
  let ere: EreJoueur | null = null;
  let lecteurPartie: LecteurMinimal | null = null;
  let themePartie: ThemeId | null = null;
  const timersPartie = new Set<ReturnType<typeof setTimeout>>();

  const auditeurs = new Set<(etat: EtatAppAudio) => void>();

  function etat(): EtatAppAudio {
    return { demarre, enLecture, enFondu, mute, volume, ecran, ere, themePartie };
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
    if (mute) notifier();
    else if (ecran === 'partie') demarrerPartie(); // AUDIO-2B : entré en partie avant tout geste
    else jouer();
  }

  /** D4 — réglage volume (persisté, appliqué à chaud si en lecture). */
  function reglerVolume(valeur: number): void {
    const borne = Number.isFinite(valeur) ? Math.min(1, Math.max(0, valeur)) : VOLUME_DEFAUT;
    volume = borne;
    ecrireReglages(stockage, { volume, mute });
    if (enLecture && !enFondu) lecteur?.setVolume(borne);
    // AUDIO-2B D2 : le réglage curseur reste maître en partie (cible ×0,70).
    if (lecteurPartie) lecteurPartie.setVolume(cibleVolumePartie());
    notifier();
  }

  /** D3 — bouton Mute (persiste). */
  function couper(): void {
    mute = true;
    ecrireReglages(stockage, { volume, mute });
    arreterLecture();
    arreterPartie(); // AUDIO-2B : le mute est total, partie comprise
    notifier();
  }

  function demasquer(): void {
    if (!mute) return;
    mute = false;
    ecrireReglages(stockage, { volume, mute });
    if (!demarre) notifier();
    else if (ecran === 'partie') demarrerPartie();
    else jouer();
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

  // --- AUDIO-2B : partie (thème d'ère, volume ×0,70, fondu enchaîné D4) ------

  /** D2 : cible de volume en partie = réglage × 0,70 (mute géré à part). */
  function cibleVolumePartie(): number {
    return volume * FACTEUR_VOLUME_PARTIE;
  }

  function arreterTimersPartie(): void {
    for (const t of timersPartie) clearTimeout(t);
    timersPartie.clear();
  }

  /** Rampe de volume sans modif lecteur : pas successifs de setVolume (lissés par setTargetAtTime). */
  function ramper(lect: LecteurMinimal, de: number, a: number, dureeMs: number): void {
    const pas = Math.max(1, Math.round(dureeMs / PAS_FONDU_ENCHAINE_MS));
    for (let i = 1; i <= pas; i++) {
      const t = setTimeout(() => {
        timersPartie.delete(t);
        // Dernière borne exacte (l'interpolation de/pass par diviser altère le double).
        lect.setVolume(i === pas ? a : de + ((a - de) * i) / pas);
      }, i * PAS_FONDU_ENCHAINE_MS);
      timersPartie.add(t);
    }
  }

  /** Arrête immédiatement le thème de partie (mute, fin de session). */
  function arreterPartie(): void {
    arreterTimersPartie();
    if (!lecteurPartie) return;
    lecteurPartie.stop();
    lecteurPartie.destroy();
    lecteurPartie = null;
    themePartie = null;
  }

  /**
   * D4/D5 — démarre (ou enchaîne vers) le thème de l'ère courante.
   * Reprise directe au bon thème (pas de défilé des ères passées) ;
   * changement d'ère = fondu enchaîné : l'ancien lecteur descend pendant que
   * le nouveau monte, sur deux instances (aucune coupure sèche).
   */
  function demarrerPartie(): void {
    if (!demarre || mute || ere === null) return;
    const theme = TABLE_ERE_VERS_THEME[ere];
    if (lecteurPartie && themePartie === theme) return; // déjà le bon thème
    const ancien = lecteurPartie;
    if (ancien) {
      // Fondu de sortie de l'ancien thème puis destruction de son instance.
      const de = cibleVolumePartie();
      ramper(ancien, de, 0, fonduEnchaineMs);
      const t = setTimeout(() => {
        timersPartie.delete(t);
        ancien.stop();
        ancien.destroy();
      }, fonduEnchaineMs + PAS_FONDU_ENCHAINE_MS);
      timersPartie.add(t);
    }
    const nouveau = fabriquePartie(theme);
    lecteurPartie = nouveau;
    themePartie = theme;
    nouveau.setVolume(0);
    void nouveau.play();
    ramper(nouveau, 0, cibleVolumePartie(), fonduEnchaineMs);
    notifier();
  }

  /** D5 — navigation accueil↔partie. `opts.ere` porte l'ère du joueur (état filtré). */
  function entrerEcran(nouvel: EcranAudio, opts?: { ere?: EreJoueur }): void {
    if (nouvel === 'accueil') {
      const venaitDePartie = ecran === 'partie';
      ecran = 'accueil';
      if (venaitDePartie) {
        // D7 : le thème courant s'achève en fondu ; le Menu revient pleine réglage.
        ere = null;
        if (lecteurPartie) {
          const sortant = lecteurPartie;
          ramper(sortant, cibleVolumePartie(), 0, fonduMs);
          const t = setTimeout(() => {
            timersPartie.delete(t);
            sortant.stop();
            sortant.destroy();
          }, fonduMs + PAS_FONDU_ENCHAINE_MS);
          timersPartie.add(t);
          lecteurPartie = null;
          themePartie = null;
        }
      }
      if (demarre && !mute && !enLecture && !enFondu) jouer();
      notifier();
      return;
    }
    // nouvel === 'partie'
    if (opts?.ere !== undefined) {
      const changement = opts.ere !== ere;
      ere = opts.ere;
      if (changement) demarrerPartie(); // D5 : reprise directe au bon thème
    }
    ecran = 'partie';
    fonduSortie(); // gardé interne : fondue le Menu une seule fois, no-op sinon
    notifier();
  }

  /** D4 — changement d'ère du joueur (état filtré). Même ère = aucune action. */
  function changerEre(nouvelle: EreJoueur): void {
    if (ecran !== 'partie' || nouvelle === ere) return;
    ere = nouvelle;
    demarrerPartie();
  }

  function detruire(): void {
    arreterLecture();
    arreterPartie();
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
    changerEre,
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
