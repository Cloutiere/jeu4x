/**
 * LABO-MUSIQUE — moteur de lecture Web Audio natif (D2 : zéro asset externe,
 * zéro dépendance npm). Façade mince au-dessus du séquenceur pur (sequenceur.ts).
 *
 * Architecture :
 * - Scheduler look-ahead déterministe (horloge matérielle AudioContext.currentTime) ;
 * - Réverbe par convolution générée déterministiquement en mémoire ;
 * - 4 timbres paramétriques chaleureux (nappe, pincé, flûte, percussion douce) ;
 * - Gestion explicite de l'autoplay policy (activerAudio() sur geste utilisateur).
 */
import partitionsJson from './partitions.json';
import {
  bornerGain,
  construireTimeline,
  extraireFenetreBoucle,
  positionDe,
} from './sequenceur.js';
import type {
  CataloguePartitions,
  EtatAudio,
  EtatLecteur,
  EvenementPlanifie,
  FacteurTempo,
  PartitionTheme,
  ThemeId,
  TimelineTheme,
} from './types.js';

export const CATALOGUE_PARTITIONS: CataloguePartitions = partitionsJson as CataloguePartitions;

export const ORDRE_THEMES: readonly ThemeId[] = ['menu', 'ancienne', 'medievale', 'industrielle', 'moderne'];

export const FACTEURS_TEMPO: readonly FacteurTempo[] = [0.75, 1, 1.25];

const PAS_SCHEDULER_MS = 45;
const LOOKAHEAD_SEC = 0.22;
const DECALAGE_DEPART_SEC = 0.05;

type AuditeurEtat = (etat: EtatLecteur) => void;

/** PRNG déterministe (LCG) pour générer bruit & réponse impulsionnelle de réverbe. */
function creerPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Génère une réponse impulsionnelle stéréo douce (salle chaude, ~2,1 s) en mémoire. */
function creerReponseReverbe(ctx: AudioContext, dureeSec = 2.1): AudioBuffer {
  const taux = ctx.sampleRate;
  const longueur = Math.floor(taux * dureeSec);
  const buffer = ctx.createBuffer(2, longueur, taux);
  const rng = creerPrng(20261202);
  for (let canal = 0; canal < 2; canal++) {
    const donnees = buffer.getChannelData(canal);
    let precedent = 0;
    for (let i = 0; i < longueur; i++) {
      const t = i / longueur;
      // Enveloppe exponentielle avec légère montée (12 ms) pour adoucir la réverbe.
      const montee = Math.min(1, i / (taux * 0.012));
      const declin = Math.pow(1 - t, 2.7);
      const blanc = rng() * 2 - 1;
      // Filtre passe-bas simple 1er ordre pour un espace chaleureux non métallique.
      precedent = precedent * 0.72 + blanc * 0.28;
      donnees[i] = precedent * montee * declin * 0.55;
    }
  }
  return buffer;
}

/** Génère un court buffer de bruit blanc déterministe pour les percussions douces. */
function creerBufferBruit(ctx: AudioContext, dureeSec = 0.5): AudioBuffer {
  const longueur = Math.floor(ctx.sampleRate * dureeSec);
  const buffer = ctx.createBuffer(1, longueur, ctx.sampleRate);
  const donnees = buffer.getChannelData(0);
  const rng = creerPrng(900142);
  for (let i = 0; i < longueur; i++) {
    donnees[i] = rng() * 2 - 1;
  }
  return buffer;
}

/** Résout le constructeur AudioContext du navigateur (ou null hors navigateur). */
function obtenirAudioContextCtor(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Lecteur Web Audio déterministe pour le labo musique.
 * Aucun AudioContext n'est ouvert tant que l'utilisateur n'a pas déclenché un geste.
 */
export class LecteurMusique {
  private themeId: ThemeId = 'menu';
  private enLecture = false;
  private boucle = true;
  private volume = 0.72;
  private facteurTempo: FacteurTempo = 1;
  private etatAudio: EtatAudio = obtenirAudioContextCtor() ? 'inactif' : 'indisponible';

  private timeline: TimelineTheme;
  private ctx: AudioContext | null = null;
  private gainMaitre: GainNode | null = null;
  private busSec: GainNode | null = null;
  private busReverbe: GainNode | null = null;
  private busSession: GainNode | null = null;
  private bufferBruit: AudioBuffer | null = null;

  private origineCtxSec = 0;
  private curseurPlanifieSec = 0;
  private dernierNotifMs = 0;
  private timerScheduler: ReturnType<typeof setInterval> | null = null;
  private auditeurs = new Set<AuditeurEtat>();

  constructor(themeInitial: ThemeId = 'menu') {
    this.themeId = themeInitial;
    this.timeline = construireTimeline(this.themeCourant(), this.facteurTempo);
  }

  themeCourant(): PartitionTheme {
    return CATALOGUE_PARTITIONS[this.themeId];
  }

  timelineCourante(): TimelineTheme {
    return this.timeline;
  }

  etat(): EtatLecteur {
    const tLogique = this.enLecture && this.ctx
      ? Math.max(0, this.ctx.currentTime - this.origineCtxSec)
      : 0;
    const position = positionDe(
      tLogique,
      this.timeline.dureeTotaleSec,
      this.timeline.dureeMesureSec,
      this.timeline.tempsParMesure,
      this.boucle,
    );
    return {
      themeId: this.themeId,
      enLecture: this.enLecture,
      boucle: this.boucle,
      volume: this.volume,
      facteurTempo: this.facteurTempo,
      etatAudio: this.etatAudio,
      position,
    };
  }

  abonner(fn: AuditeurEtat): () => void {
    this.auditeurs.add(fn);
    fn(this.etat());
    return () => {
      this.auditeurs.delete(fn);
    };
  }

  private notifier(): void {
    const snap = this.etat();
    for (const fn of this.auditeurs) fn(snap);
  }

  /**
   * Initialise ou reprend l'AudioContext. À appeler dans un gestionnaire de clic
   * (politique autoplay des navigateurs).
   */
  async activerAudio(): Promise<boolean> {
    const Ctor = obtenirAudioContextCtor();
    if (!Ctor) {
      this.etatAudio = 'indisponible';
      this.notifier();
      return false;
    }
    if (!this.ctx) {
      const ctx = new Ctor();
      this.ctx = ctx;

      const compresseur = ctx.createDynamicsCompressor();
      compresseur.threshold.value = -16;
      compresseur.knee.value = 18;
      compresseur.ratio.value = 3;
      compresseur.attack.value = 0.015;
      compresseur.release.value = 0.2;

      const gainMaitre = ctx.createGain();
      gainMaitre.gain.value = this.volume;

      const busSec = ctx.createGain();
      busSec.gain.value = 0.74;

      const convolver = ctx.createConvolver();
      convolver.buffer = creerReponseReverbe(ctx);

      const filtreRev = ctx.createBiquadFilter();
      filtreRev.type = 'lowpass';
      filtreRev.frequency.value = 3400;

      const busReverbe = ctx.createGain();
      busReverbe.gain.value = 0.28;

      busSec.connect(gainMaitre);
      busReverbe.connect(convolver);
      convolver.connect(filtreRev);
      filtreRev.connect(gainMaitre);

      gainMaitre.connect(compresseur);
      compresseur.connect(ctx.destination);

      this.gainMaitre = gainMaitre;
      this.busSec = busSec;
      this.busReverbe = busReverbe;
      this.bufferBruit = creerBufferBruit(ctx);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.etatAudio = this.ctx.state === 'running' ? 'pret' : 'inactif';
    this.notifier();
    return this.etatAudio === 'pret';
  }

  /** Démarre (ou redémarre) la lecture du thème sélectionné. */
  async play(): Promise<void> {
    const ok = await this.activerAudio();
    if (!ok || !this.ctx) return;

    this.couperVoixActives();
    this.creerBusSession();

    this.timeline = construireTimeline(this.themeCourant(), this.facteurTempo);
    this.origineCtxSec = this.ctx.currentTime + DECALAGE_DEPART_SEC;
    this.curseurPlanifieSec = 0;
    this.enLecture = true;

    this.planifierFenetre();
    this.demarrerTimer();
    this.notifier();
  }

  /** Arrête proprement la lecture (fondu 30 ms sans clic). */
  stop(): void {
    this.arreterTimer();
    this.couperVoixActives();
    this.enLecture = false;
    this.curseurPlanifieSec = 0;
    this.notifier();
  }

  /** Sélectionne un autre thème ; s'il était en lecture, enchaîne immédiatement. */
  async setTheme(id: ThemeId): Promise<void> {
    if (this.themeId === id && !this.enLecture) return;
    const jouait = this.enLecture;
    this.themeId = id;
    this.timeline = construireTimeline(this.themeCourant(), this.facteurTempo);
    if (jouait) {
      await this.play();
    } else {
      this.notifier();
    }
  }

  /** Active ou désactive le bouclage sans couture. */
  setBoucle(actif: boolean): void {
    this.boucle = actif;
    this.notifier();
  }

  /** Règle le volume maître dans [0, 1] avec lissage sans clic. */
  setVolume(valeur: number): void {
    this.volume = bornerGain(valeur);
    if (this.ctx && this.gainMaitre) {
      this.gainMaitre.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    this.notifier();
  }

  /**
   * Règle le multiplicateur de tempo (×0.75 / ×1 / ×1.25).
   * En cours de lecture, préserve la progression dans le cycle sans saut brutal.
   */
  setTempoFacteur(facteur: FacteurTempo): void {
    if (this.facteurTempo === facteur) return;
    const jouait = this.enLecture && this.ctx !== null;
    const progressionCourante = jouait && this.ctx
      ? positionDe(
          Math.max(0, this.ctx.currentTime - this.origineCtxSec),
          this.timeline.dureeTotaleSec,
          this.timeline.dureeMesureSec,
          this.timeline.tempsParMesure,
          this.boucle,
        ).progression
      : 0;

    this.facteurTempo = facteur;
    this.timeline = construireTimeline(this.themeCourant(), this.facteurTempo);

    if (jouait && this.ctx) {
      this.couperVoixActives();
      this.creerBusSession();
      const nouveauTempsCycle = progressionCourante * this.timeline.dureeTotaleSec;
      this.origineCtxSec = this.ctx.currentTime - nouveauTempsCycle + DECALAGE_DEPART_SEC;
      this.curseurPlanifieSec = nouveauTempsCycle;
      this.planifierFenetre();
    }
    this.notifier();
  }

  /** Libère les ressources timers et Web Audio au démontage du composant. */
  destroy(): void {
    this.stop();
    this.auditeurs.clear();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.gainMaitre = null;
    this.busSec = null;
    this.busReverbe = null;
    this.busSession = null;
  }

  // --- Routage interne de session (permet des arrêts sans clic) ---------------

  private creerBusSession(): void {
    if (!this.ctx || !this.busSec || !this.busReverbe) return;
    const bus = this.ctx.createGain();
    bus.gain.value = this.themeCourant().gainTheme;
    bus.connect(this.busSec);
    bus.connect(this.busReverbe);
    this.busSession = bus;
  }

  private couperVoixActives(): void {
    const ancien = this.busSession;
    this.busSession = null;
    if (!ancien || !this.ctx) return;
    const t = this.ctx.currentTime;
    try {
      ancien.gain.cancelScheduledValues(t);
      ancien.gain.setValueAtTime(ancien.gain.value, t);
      ancien.gain.linearRampToValueAtTime(0.0001, t + 0.03);
      setTimeout(() => {
        try {
          ancien.disconnect();
        } catch {
          // Déjà déconnecté.
        }
      }, 60);
    } catch {
      // Contexte déjà fermé.
    }
  }

  // --- Scheduler look-ahead ---------------------------------------------------

  private demarrerTimer(): void {
    this.arreterTimer();
    this.dernierNotifMs = Date.now();
    this.timerScheduler = setInterval(() => {
      this.planifierFenetre();
      const maintenant = Date.now();
      if (maintenant - this.dernierNotifMs >= 120) {
        this.dernierNotifMs = maintenant;
        this.notifier();
      }
    }, PAS_SCHEDULER_MS);
  }

  private arreterTimer(): void {
    if (this.timerScheduler !== null) {
      clearInterval(this.timerScheduler);
      this.timerScheduler = null;
    }
  }

  private planifierFenetre(): void {
    if (!this.enLecture || !this.ctx || !this.busSession) return;
    const maintenantLogique = Math.max(0, this.ctx.currentTime - this.origineCtxSec);
    const finFenetre = maintenantLogique + LOOKAHEAD_SEC;

    const evenements = extraireFenetreBoucle(
      this.timeline,
      this.curseurPlanifieSec,
      finFenetre,
      this.boucle,
    );
    for (const ev of evenements) {
      const debutCtx = this.origineCtxSec + ev.absoluSec;
      if (debutCtx >= this.ctx.currentTime - 0.01) {
        this.synthetiserEvenement(ev, Math.max(debutCtx, this.ctx.currentTime + 0.005));
      }
    }
    this.curseurPlanifieSec = Math.max(this.curseurPlanifieSec, finFenetre);

    if (!this.boucle && maintenantLogique >= this.timeline.dureeTotaleSec + 0.25) {
      this.stop();
    }
  }

  // --- Synthèse des 4 timbres Web Audio purs ----------------------------------

  private synthetiserEvenement(ev: EvenementPlanifie, debut: number): void {
    if (!this.ctx || !this.busSession) return;
    switch (ev.timbre) {
      case 'nappe':
        this.jouerNappe(ev.frequence, debut, ev.dureeSec, ev.vel);
        break;
      case 'pince':
        this.jouerPince(ev.frequence, debut, ev.dureeSec, ev.vel);
        break;
      case 'flute':
        this.jouerFlute(ev.frequence, debut, ev.dureeSec, ev.vel);
        break;
      case 'percussion':
        this.jouerPercussion(ev.coup ?? 'grave', ev.frequence, debut, ev.dureeSec, ev.vel);
        break;
    }
  }

  /** Nappe douce (cordes / chœur / orgue chaud) : 2 oscillateurs désaccordés + LPF. */
  private jouerNappe(freq: number, debut: number, duree: number, vel: number): void {
    const ctx = this.ctx!;
    const sortie = this.busSession!;
    const attaque = Math.min(0.32, duree * 0.3);
    const relache = 0.42;
    const finNote = debut + duree + relache;
    const niveau = Math.max(0.0002, vel * 0.24);

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, debut);
    oscA.detune.setValueAtTime(-4.5, debut);

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(freq, debut);
    oscB.detune.setValueAtTime(4.5, debut);

    const filtre = ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.setValueAtTime(Math.min(1350, Math.max(520, freq * 3.2)), debut);
    filtre.Q.setValueAtTime(0.7, debut);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, debut);
    env.gain.linearRampToValueAtTime(niveau, debut + attaque);
    env.gain.setValueAtTime(niveau * 0.9, debut + duree);
    env.gain.exponentialRampToValueAtTime(0.0001, finNote);

    oscA.connect(filtre);
    oscB.connect(filtre);
    filtre.connect(env);
    env.connect(sortie);

    oscA.start(debut);
    oscB.start(debut);
    oscA.stop(finNote + 0.03);
    oscB.stop(finNote + 0.03);
  }

  /** Corde pincée (lyre / harpe / luth) : filtre décroissant + harmonique d'octave. */
  private jouerPince(freq: number, debut: number, duree: number, vel: number): void {
    const ctx = this.ctx!;
    const sortie = this.busSession!;
    const declin = Math.max(0.45, Math.min(2.2, duree * 1.35));
    const finNote = debut + declin + 0.08;
    const niveau = Math.max(0.0002, vel * 0.32);

    const oscFond = ctx.createOscillator();
    oscFond.type = 'triangle';
    oscFond.frequency.setValueAtTime(freq, debut);

    const oscOct = ctx.createOscillator();
    oscOct.type = 'sine';
    oscOct.frequency.setValueAtTime(freq * 2, debut);

    const gainOct = ctx.createGain();
    gainOct.gain.setValueAtTime(0.28, debut);
    gainOct.gain.exponentialRampToValueAtTime(0.04, debut + Math.min(0.3, declin * 0.5));

    const filtre = ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.setValueAtTime(Math.min(3600, freq * 6), debut);
    filtre.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 1.6), debut + Math.min(0.32, declin));
    filtre.Q.setValueAtTime(1.1, debut);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, debut);
    env.gain.linearRampToValueAtTime(niveau, debut + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, finNote);

    oscFond.connect(filtre);
    oscOct.connect(gainOct);
    gainOct.connect(filtre);
    filtre.connect(env);
    env.connect(sortie);

    oscFond.start(debut);
    oscOct.start(debut);
    oscFond.stop(finNote + 0.03);
    oscOct.stop(finNote + 0.03);
  }

  /** Flûte / cor doux : sine + léger triangle + vibrato discret + enveloppe chantante. */
  private jouerFlute(freq: number, debut: number, duree: number, vel: number): void {
    const ctx = this.ctx!;
    const sortie = this.busSession!;
    const attaque = Math.min(0.11, duree * 0.25);
    const relache = 0.24;
    const finNote = debut + duree + relache;
    const niveau = Math.max(0.0002, vel * 0.28);

    const oscSine = ctx.createOscillator();
    oscSine.type = 'sine';
    oscSine.frequency.setValueAtTime(freq, debut);

    const oscTri = ctx.createOscillator();
    oscTri.type = 'triangle';
    oscTri.frequency.setValueAtTime(freq, debut);

    const gainTri = ctx.createGain();
    gainTri.gain.setValueAtTime(0.24, debut);

    // Vibrato léger qui s'installe sur les notes tenues.
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.1, debut);
    const gainLfo = ctx.createGain();
    gainLfo.gain.setValueAtTime(0, debut);
    gainLfo.gain.linearRampToValueAtTime(freq * 0.0032, debut + Math.min(0.35, duree * 0.6));
    lfo.connect(gainLfo);
    gainLfo.connect(oscSine.frequency);
    gainLfo.connect(oscTri.frequency);

    const filtre = ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.setValueAtTime(Math.min(2400, freq * 3.6), debut);
    filtre.Q.setValueAtTime(0.8, debut);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, debut);
    env.gain.linearRampToValueAtTime(niveau, debut + attaque);
    env.gain.setValueAtTime(niveau * 0.88, debut + Math.max(attaque, duree * 0.92));
    env.gain.exponentialRampToValueAtTime(0.0001, finNote);

    oscSine.connect(filtre);
    oscTri.connect(gainTri);
    gainTri.connect(filtre);
    filtre.connect(env);
    env.connect(sortie);

    oscSine.start(debut);
    oscTri.start(debut);
    lfo.start(debut);
    oscSine.stop(finNote + 0.03);
    oscTri.stop(finNote + 0.03);
    lfo.stop(finNote + 0.03);
  }

  /** Percussions douces : tambour sur cadre grave/aigu et timbale orchestrale. */
  private jouerPercussion(
    coup: 'grave' | 'aigu' | 'timbale',
    freq: number,
    debut: number,
    duree: number,
    vel: number,
  ): void {
    const ctx = this.ctx!;
    const sortie = this.busSession!;

    if (coup === 'timbale') {
      const declin = Math.max(0.45, Math.min(1.4, duree));
      const fin = debut + declin + 0.05;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 1.07, debut);
      osc.frequency.exponentialRampToValueAtTime(freq, debut + 0.065);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, debut);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, vel * 0.42), debut + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, fin);

      osc.connect(env);
      env.connect(sortie);
      osc.start(debut);
      osc.stop(fin + 0.02);
      return;
    }

    if (coup === 'grave') {
      const fin = debut + 0.28;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(126, debut);
      osc.frequency.exponentialRampToValueAtTime(56, debut + 0.095);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, debut);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, vel * 0.45), debut + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, fin);

      osc.connect(env);
      env.connect(sortie);
      osc.start(debut);
      osc.stop(fin + 0.02);

      // Léger toucher de peau filtré passe-bas.
      if (this.bufferBruit) {
        const bruit = ctx.createBufferSource();
        bruit.buffer = this.bufferBruit;
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(360, debut);
        const envBruit = ctx.createGain();
        envBruit.gain.setValueAtTime(Math.max(0.0002, vel * 0.14), debut);
        envBruit.gain.exponentialRampToValueAtTime(0.0001, debut + 0.06);
        bruit.connect(lpf);
        lpf.connect(envBruit);
        envBruit.connect(sortie);
        bruit.start(debut);
        bruit.stop(debut + 0.07);
      }
      return;
    }

    // 'aigu' : bord de tambour sur cadre doux.
    const fin = debut + 0.11;
    if (this.bufferBruit) {
      const bruit = ctx.createBufferSource();
      bruit.buffer = this.bufferBruit;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(980, debut);
      bpf.Q.setValueAtTime(2.6, debut);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, debut);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, vel * 0.22), debut + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, fin);
      bruit.connect(bpf);
      bpf.connect(env);
      env.connect(sortie);
      bruit.start(debut);
      bruit.stop(fin + 0.02);
    }
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(255, debut);
    const envOsc = ctx.createGain();
    envOsc.gain.setValueAtTime(0.0001, debut);
    envOsc.gain.linearRampToValueAtTime(Math.max(0.0002, vel * 0.14), debut + 0.004);
    envOsc.gain.exponentialRampToValueAtTime(0.0001, debut + 0.055);
    osc.connect(envOsc);
    envOsc.connect(sortie);
    osc.start(debut);
    osc.stop(debut + 0.065);
  }
}

export function creerLecteurMusique(themeInitial: ThemeId = 'menu'): LecteurMusique {
  return new LecteurMusique(themeInitial);
}
