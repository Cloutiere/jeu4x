<script lang="ts">
  /**
   * Page de partie (Phase 3) : carte PixiJS (GameCanvas), barre supérieure,
   * panneaux unité/ville, journal, playback des événements (L4) et overlays
   * (résolution, victoire, toasts). La vue « état brut » reste accessible
   * (repliable) — outil de référence ; le mode reveal est sur #/debug/<code>.
   *
   * Playback (L4) : rejoue les événements reçus (TurnResult ET
   * Snapshot.missedEvents après reconnexion — §3.4-4). Un Snapshot purge
   * d'abord l'animation en cours (l'état reçu est l'autorité) via le hook
   * onMessage, appelé AVANT la mise à jour de la vue.
   */
  import { onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import type { GameEvent } from '@game/shared';
  import type { GameState } from '@game/shared';
  import type { Hex } from '@game/rules';
  import { CULTURE, GOVERNMENTS, TECHS, WONDERS, angkorEligibleWonders, conversionGains, cityGoldMultOf, empireGoldMultOf, settledGpMultiplier, nextEconomyMilestone, allKnownTechs, interiorCitizenFor, activeTraitsOf, blocagesFinDeTour, libelleBlocageFinDeTour } from '@game/rules';
  import { civName, civLeader } from '../lib/labels.js';
  import { obtenirServiceAudioApp, type EreJoueur } from '../lib/musique/audio-app.js';
  // RAPPORT-ENGAGEMENT : libellés des types d'unités + id barbare.
  import { BARBARIAN_ID, unitType } from '@game/rules';
  import { nationDe } from '../lib/nations.js';
  // HANG-LOCAL UX (Erik 01/10 · option 2) : ville à montrer à l'apparition
  // d'un blocage de fin de tour (miroir « unités sans ordre »).
  import { villeDuPremierBlocageProduction, menuAOuvrir, villeVoisine } from '../lib/blocages.js';
  // UI-JEU-T1 (Erik 01/10) : calque dev (D1) + portrait de dirigeant (D4).
  import { calqueDev, basculerCalqueDev, raccourciCalqueDev } from '../lib/calqueDev.js';
  import { portraitDirigeant } from '../lib/dirigeants.js';
  import { resumesDeCase, casesDeCombat, derniereCaseDeCombat } from '../lib/rapport.js';
  import type { ResumeCase } from '../lib/rapport.js';
  import { playerColor } from '../lib/render/textures.js';
  // JEV-FUMEE-LOBBY (retour Erik 28/10) : pastille de COULEUR par adversaire
  // dans le bandeau — la même que ses bannières en carte (paletteId → factions4).
  import { FACTIONS4, paletteDe } from '../lib/render/accents.js';
  import { sectionSuggeree } from '../lib/officialisation.js';
  import RapportCombat from '../components/RapportCombat.svelte';
  // FULLSCREEN-PERF · L0 : mini HUD perf (FPS + résolution rendue), calque dev seulement.
  import HudPerf from '../components/HudPerf.svelte';
  // FULLSCREEN-PERF · L2 (c) : curseur « Qualité de rendu » (calque dev).
  import { QUALITES, changerQualiteRendu, qualiteDepuisValeur, qualiteRendu } from '../lib/qualiteRendu.js';
  // GODMODE-BOUTON (Erik 04/11) : garde de visibilité + reconnaissance du chord.
  import { autreHumainPresent, actionGodMode } from '../lib/godmode.js';
  import { createGameClient } from '../lib/gameClient.js';
  import type { GameClient, GameView } from '../lib/gameClient.js';
  import { createUiState, selectNothing, createVueVille } from '../lib/render/ui.js';
  import type { UiStore } from '../lib/render/ui.js';
  import { Playback } from '../lib/render/playback.js';
  import { rightClickAction, annulationOrdre, unitsWithoutOrders, myEngineId, ordersEditable } from '../lib/render/interaction.js';
  // FLUIDITE-SELECTION (Erik 05/11, tranche 1) : cyclage des unités + caméra glissante.
  import { prochaineUniteDisponible, SEUILS_FLUIDITE, etatInteraction } from '../lib/render/fsm-interaction.js';
  import { mouvementsVersRally } from '../lib/geste-armee.js';
  import type { ClickAction } from '../lib/render/interaction.js';
  import { unexecutedOrders } from '../lib/feedback.js';
  import { replayPair, cloneEtatReplay, appliquerEvenement } from '../lib/replay.js';
  import { config, rendu3dAutorise, bascule3dAutorisee } from '../lib/config.js';
  import GameCanvas from '../lib/render/GameCanvas.svelte';
  // UI-JEU-T3 : minimap + filtres (panneau au-dessus, façon Civ VI) ; le
  // bouton « Rendements » du calque dev a MIGRÉ dans le panneau (D4).
  import Minimap from '../lib/render/Minimap.svelte';
  import { filtresCarte, cycleRendements } from '../lib/filtresCarte.js';
  import UnitPanel from '../components/UnitPanel.svelte';
  import PropositionArmee from '../components/PropositionArmee.svelte';
  import { propositionsArmees, type PropositionArmee as PropositionArmeeT } from '../lib/geste-armee.js';
  // MENU-VILLE-QUEUE · D4 : CityView (vue ville zoomée) est DORMANT — plus
  // aucun montage ; le code reste réactivable. Le panneau de ville GAUCHE le
  // remplace au clic simple (D3).
  // import CityView from '../components/CityView.svelte';
  import PanneauVille from '../components/PanneauVille.svelte';
  import TechTree from '../components/TechTree.svelte';
  import Journal from '../components/Journal.svelte';
  // HANDOFF-CHRONIQUES · L2 : la Chronique unifiée remplace Historique +
  // Journal dans la colonne droite (le Journal de débogue migre dans le
  // menu Paramètres — D6).
  import Chroniques from '../components/Chroniques.svelte';
  import { chargerChronique, entreesChronique, oublierCleChronique, pousserEntrees, pousserInfo, resetChronique } from '../lib/chronique.js';
  import type { ContexteChronique } from '../lib/chronique.js';
  // CHAT-SOCLE (Erik 29/10) : onglet 💬 de la colonne droite + popup de
  // première rencontre (PlayerMet — fait de fog R-73).
  import Chat from '../components/Chat.svelte';
  import RencontreModale from '../components/RencontreModale.svelte';
  import { chat, reinitialiserChat, fermerPopupRencontre } from '../lib/chat.js';
  import { tileKeyOf } from '@game/rules';
  import GovernmentPanel from '../components/GovernmentPanel.svelte';
  import RegimesModale from '../components/RegimesModale.svelte';
  // DIPLOMATIE-T2 (Erik 28/10, D5) : modale de négociation.
  import NegociationModale from '../components/NegociationModale.svelte';

  let { code }: { code: string } = $props();

  let lastReplayedSeq = -1;
  const playback = new Playback();

  // 7h · R-122 : les techs de GOUVERNEMENT (invitation du conseiller —
  // bascule sans Anarchie pendant le tour qui suit leur complétion).
  const GOVERNMENT_TECHS = Object.values(GOVERNMENTS)
    .map((g) => g.tech)
    .filter((t): t is string => !!t);
  const GOVERNMENT_TECH_NAMES: Record<string, string> = Object.fromEntries(
    Object.values(GOVERNMENTS)
      .filter((g) => g.tech)
      .map((g) => [g.tech as string, g.name]),
  );

  // Toasts d'erreur réseau/ordres + annonces culturelles 7f (ONU disponible /
  // suspendue) — les toasts d'événements viennent du playback.
  const toasts = playback.toasts;
  let errorToasts = $state<Array<{ id: number; text: string; kind: 'good' | 'bad' | 'info' }>>([]);
  let errorToastId = 1;
  // HANDOFF-CHRONIQUES · D1 : les toasts UTILES hors événements (refus
  // d'ordre, avertissements du conseiller, erreurs réseau) alimentent aussi la
  // Chronique (entrées « monde » info/bad). Les événements du moteur, eux,
  // sont chroniqués une seule fois via le mapping (subcription vue ci-dessous).
  function pushErrorToast(text: string, kind: 'good' | 'bad' | 'info' = 'bad'): void {
    pousserInfo(text, kind, get(view)?.turn ?? 0);
    const id = errorToastId++;
    errorToasts = [...errorToasts, { id, text, kind }];
    setTimeout(() => {
      errorToasts = errorToasts.filter((t) => t.id !== id);
    }, 5000);
  }

  // ORDRES-UNITES · D6 (décisions d'Erik du 06/10) : gestionnaire central des
  // raccourcis d'ordre — F Fortifier · H Soigner · S Vigilance · Z/Espace
  // Passer · B Fonder, sur l'unité sélectionnée uniquement. Gardes : modale
  // ouverte (régimes, victoire), relecture active, vue ville, saisie texte
  // (chat futur), modificateurs, tour non éditable, unité absente/ennemie.
  function raccourciOrdreUnite(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const touche = e.key.toLowerCase();
    if (!['f', 'h', 's', 'z', ' ', 'b'].includes(touche)) return;
    const cible = e.target as HTMLElement | null;
    if (cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA' || cible.tagName === 'SELECT' || cible.isContentEditable)) return;
    if (showRegimesModale || showVictory || replayActif || get(vueVille) !== null) return;
    const u = get(ui);
    if (u.selectedCityId !== null || u.draft || !u.selectedUnitId) return;
    const v = get(view);
    if (!v.state || !ordersEditable(v)) return;
    const unit = v.state.units[u.selectedUnitId];
    if (!unit || unit.owner !== myEngineId(v)) return;
    const envoyer = (type: 'Fortify' | 'Heal' | 'Sleep' | 'Pass' | 'FoundCity'): void => {
      e.preventDefault();
      client.submitOrder({ type, unitId: unit.id });
    };
    switch (touche) {
      case 'f':
        if (unit.stabilized && !unit.fortified) envoyer('Fortify'); // R-174 : réservé au stabilisé
        break;
      case 'h':
        envoyer('Heal'); // le moteur refuse nommément (territoire ennemi) ; le bouton est le miroir UI
        break;
      case 's':
        envoyer('Sleep');
        break;
      case 'z':
      case ' ':
        envoyer('Pass');
        break;
      case 'b':
        if (unitType(unit.type).canFoundCity) envoyer('FoundCity'); // validation inchangée (T-09…)
        break;
    }
  }
  // GOD-MODE (décisions d'Erik du 22/10, D3) : combo Ctrl+J puis G (chord —
  // deux touches simultanées étant impossibles) bascule la révélation
  // complète de la carte. Gardes habituelles : jamais pendant une saisie
  // texte ; partie active requise. Le client n'active JAMAIS localement :
  // le serveur confirme par le Snapshot (`godMode` — refus si un autre
  // humain participe, D1). GODMODE-BOUTON (Erik 04/11, D2) : l'ancien
  // second doigt W est RETIRÉ — Ctrl+W ferme l'onglet en navigateur ;
  // G = god. Le bouton « God mode » de la barre DEV appelle la MÊME bascule.
  let godModeArme = 0;
  // FLUIDITE-SELECTION (Erik 05/11, D-D) : le cyclage AUTOMATIQUE est
  // désactivable (toggle barre DEV à côté de God mode) ; état par défaut =
  // ACTIVÉ. Le cyclage MANUEL (touche N, D-C) n'est jamais touché.
  let cyclageAuto = $state(true);
  function basculerCyclageAuto(): void {
    cyclageAuto = !cyclageAuto;
  }

  /**
   * FLUIDITE-SELECTION (D-B/D-C) — le cyclage : sélectionne la PROCHAINE
   * unité du joueur disponible (helper pur `prochaineUniteDisponible`, ordre
   * stable par id) et fait GLISSER la caméra vers sa case (400 ms, data
   * driven — au labo à l'œil). Auto (`manuel: false`) : fin de file =
   * retour à l'état inactif (pas de rebouclage vertigineux) ; manuel (N) :
   * rebouclage. Le compteur « en attente d'ordres » reste.
   */
  function cyclerUnite(manuel: boolean): void {
    const v = get(view);
    if (!v.state || !ordersEditable(v)) return;
    if (!manuel && (replayActif || get(vueVille) !== null || showRegimesModale || showVictory || showIdleDialog)) return;
    const courante = get(ui).selectedUnitId;
    const next = prochaineUniteDisponible(v, courante, { boucler: manuel });
    if (!next) {
      if (!manuel && etatInteraction(get(ui)) === 'uniteSelectionnee') selectNothing(ui);
      return;
    }
    const u = v.state.units[next]!;
    ui.set({ selectedUnitId: next, selectedCityId: null, draft: null });
    canvasApi?.centerOnHexAnime({ q: u.q, r: u.r }, SEUILS_FLUIDITE.cameraLerpMs);
  }

  /** D-C — la touche N : cyclage manuel (Espace est pris par la fin de tour). */
  function raccourciCyclage(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key.toLowerCase() !== 'n') return;
    const cible = e.target as HTMLElement | null;
    if (cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA' || cible.tagName === 'SELECT' || cible.isContentEditable)) return;
    if (showRegimesModale || showVictory || replayActif || get(vueVille) !== null) return;
    e.preventDefault();
    cyclerUnite(true);
  }

  function basculerGodMode(): void {
    const v = get(view);
    if (!v.state || v.status !== 'active') return;
    client.toggleGodMode(!v.godMode);
  }
  function raccourciGodMode(e: KeyboardEvent): void {
    const cible = e.target as HTMLElement | null;
    if (cible && (cible.tagName === 'INPUT' || cible.tagName === 'TEXTAREA' || cible.tagName === 'SELECT' || cible.isContentEditable)) return;
    const action = actionGodMode(e.key.toLowerCase(), e.ctrlKey, e.altKey, e.metaKey, godModeArme, Date.now());
    if (action === 'armer') {
      godModeArme = Date.now();
      e.preventDefault();
      return;
    }
    if (action === 'basculer') {
      godModeArme = 0;
      e.preventDefault();
      basculerGodMode();
    }
  }
  // D7 : une partie = une Chronique persistante (charge à l'entrée, purge le
  // store global — la SPA survit au changement de partie).
  oublierCleChronique();
  resetChronique();
  chargerChronique(code);
  // CHAT-SOCLE : une partie = un chat (miroir de la Chronique — la SPA
  // survit au changement de partie, le store est remis à zéro à l'entrée).
  reinitialiserChat();

  const client: GameClient = createGameClient(code, {
    onMessage(message) {
      // Resync/reconnexion : le snapshot reçu prime sur toute animation.
      // REPLAY-RESOLUTION (L2) : un Snapshot purge aussi la paire (fait dans
      // gameClient) — la relecture en cours cesse, l'état reçu est l'autorité.
      if (message.type === 'Snapshot') terminerReplay();
      // CHAT-SOCLE (D3) : à chaque accueil (connexion/reconnexion), tirer
      // l'historique complet visible — le chat survit à la reconnexion.
      if (message.type === 'Welcome') client.demanderHistoriqueChat();
      // REPLAY-RESOLUTION (D1) : un nouveau TurnResult remplace la paire —
      // la relecture en cours est quittée (elle portait l'ancien tour).
      if (message.type === 'TurnResult') terminerReplay();
      // T3 (Erik 31/10, D2-a) : déclaration REFUSÉE par la Grande Muraille —
      // raison nommée du moteur explicitée (miroir AttackRefused 'paix').
      if (message.type === 'OrderAck' && !message.accepted && message.reason === 'grande_muraille') {
        pushErrorToast('La GRANDE MURAILLE de cette nation IMPOSE la paix — déclaration de guerre impossible (obsolète : Ingénierie)');
      }
      // FLUIDITE-SELECTION (Erik 05/11, D-B) : ordre PASSIF accepté sur
      // l'unité sélectionnée (Fortifier/Vigilance/Sommeil/Passer/Fonder —
      // le raccourci clavier ET le bouton du panneau passent ici) → la
      // sélection bascule automatiquement sur la prochaine unité disponible,
      // caméra glissante (toggle cyclageAuto).
      if (message.type === 'OrderAck' && message.accepted && message.order && cyclageAuto) {
        const o = message.order;
        const passif = o.type === 'Fortify' || o.type === 'Sleep' || o.type === 'Heal' || o.type === 'Pass' || o.type === 'FoundCity';
        if (passif && 'unitId' in o && o.unitId === get(ui).selectedUnitId) cyclerUnite(false);
      }
      // Polish Phase 5 : un ordre écarté par le moteur à la résolution est
      // signalé (le hook voit les ordres d'AVANT la mise à jour de la vue).
      if (message.type === 'TurnResult') {
        const previous = get(view).orders;
        for (const f of unexecutedOrders(previous, message.events, message.state)) {
          pushErrorToast(`Ordre non exécuté (${f.unitId}) : ${f.label}`);
        }
        // MERVEILLE-EXCLUSIVITE-PUBLIQUE (Erik 05/10, volet 3) : un ordre de
        // production refusé à la résolution est annoncé EN DIRECT (miroir de
        // la chronique — plus de file vide sans explication).
        for (const ev of message.events) {
          if (ev.type === 'ProductionRefused' && ev.owner === myEngineId(get(view))) {
            pushErrorToast(`Ordre non exécuté : ${ev.reason}`);
          }
          // ORDRES-UNITES (06/10) : retours directs — vente créditée,
          // réveil de vigilance, refus de soin en territoire ennemi.
          const moi = myEngineId(get(view));
          if (ev.type === 'UnitSold' && ev.owner === moi) {
            pushErrorToast(`${ev.unitId} vendue — +${ev.amount} or`, 'good');
          } else if (ev.type === 'SleepWoke' && ev.owner === moi) {
            pushErrorToast(`${ev.unitId} réveillée — ennemi en vue`, 'bad');
          } else if (ev.type === 'HealRefused' && ev.owner === moi) {
            pushErrorToast(`Soin refusé (${ev.unitId}) — territoire ennemi`, 'bad');
          }
        }
        // FLUIDITE-SELECTION (Erik 05/11, D-B) : l'unité sélectionnée a
        // ÉPUISÉ ses PM à la résolution — son Move/MultiStep du tour
        // précédent est entièrement consommé (plus d'ordre soumis, pas de
        // chemin gelé, pas de fortification) → cyclage auto (caméra
        // glissante) vers la prochaine unité en attente d'ordres.
        const couranteSelection = get(ui).selectedUnitId;
        if (cyclageAuto && couranteSelection && !replayActif) {
          const uResolue = message.state.units[couranteSelection];
          const avaitOrdre = previous.some(
            (o) => 'unitId' in o && o.unitId === couranteSelection && (o.type === 'Move' || o.type === 'MultiStep'),
          );
          if (uResolue && !uResolue.aboard && !uResolue.order && !uResolue.fortified && avaitOrdre) cyclerUnite(false);
        }
        // HANG-LOCAL UX (Erik 01/10 · option 2) : apparition d'un blocage de
        // fin de tour dans le nouvel état → orienter vers la ville fautive
        // (miroir « unités sans ordre » : sélection + centrage, zoom
        // préservé). Le motif s'affiche au clic du bouton (option 1) et en
        // vue ville ; inutile pendant la vue ville (déjà sur place) ou la
        // reconnexion (Snapshot, pas de nouvelle apparition).
        const moi = myEngineId(get(view));
        if (moi && get(vueVille) === null) {
          const blocages = blocagesFinDeTour(message.state, moi, []);
          const cityId = villeDuPremierBlocageProduction(blocages);
          const ville = cityId ? message.state.cities[cityId] : undefined;
          if (ville) {
            ui.set({ selectedUnitId: null, selectedCityId: cityId, draft: null });
            canvasApi?.centerOnHex({ q: ville.q, r: ville.r });
          }
        }
      }
    },
  });
  onDestroy(() => client.close());

  const view = client.view;
  const status = client.status;
  const error = client.error;
  const ui: UiStore = createUiState();
  onDestroy(() => selectNothing(ui));

  // ---------------------------------------------------------------------
  // MENU-VILLE (décisions d'Erik du 13/09) — état de VUE VILLE (client
  // uniquement, jamais dans l'état du GameDO). Double-clic sur une ville =
  // zoom incliné + tuiles + menu dédié (CityView) ; tous les menus actuels
  // disparaissent et les actions de carte sont inaccessibles. Sortie :
  // bouton fermer, Échap ou double-clic hors de la ville — retour animé.
  // MENU-VILLE-QUEUE · D4 (décision d'Erik du 02/10) : la vue ville zoomée
  // est ABANDONNÉE — le double-clic n'ouvre plus rien (même chose qu'un clic
  // simple), le store ci-dessous n'est plus ALIMENTÉ ni branché au canvas
  // (entrerVueVille/sortirVueVille/vueVille restent DORMANTS, réactivables ;
  // le canvas garde ses props optionnelles onEnterVueVille/vueVilleId).
  // ---------------------------------------------------------------------
  const vueVille = createVueVille();
  onDestroy(() => vueVille.set(null));
  // VUE-VILLE-PERF · D3 : le menu de ville (CityView — $derived lourds) n'est
  // MONTÉ qu'à la fin de l'animation d'entrée (signal `onVueVillePret` du
  // canvas) ; la sortie le démonte immédiatement (comportement inchangé).
  let vueVilleMontee = $state(false);
  function entrerVueVille(cityId: string): void {
    vueVilleMontee = false;
    selectNothing(ui); // plus aucune sélection unité/ville pendant la vue
    vueVille.set(cityId);
  }
  function sortirVueVille(): void {
    vueVilleMontee = false;
    vueVille.set(null);
  }
  const vueVilleActive = $derived($vueVille !== null);

  // Lien vers le mode reveal (#/debug) — jamais dans un build de production.
  const devMode = import.meta.env.DEV;

  /** Icône optionnelle : masquée silencieusement si l'asset est absent. */
  function hideImg(e: Event): void {
    (e.currentTarget as HTMLElement | null)?.style.setProperty('display', 'none');
  }

  /** BOT-TD : « facile » → « Facile » (détail du bot dans les pastilles). */
  function capitalise(s: string): string {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }

  /** 7l · Commerce de base des terrains (miroir §2 — GPT d'affichage ;
   *  le commerce du centre-ville suit la tranche démographique — R-60bis). */
  const TERRAIN_COMMERCE: Record<string, number> = {
    prairie: 0,
    plaine: 0,
    foret: 0,
    colline: 0,
    montagne: 0,
    desert: 1,
    eau: 2,
    ocean: 2,
    ville: 0, // ALIGNEMENT-CROISSANCE : la case de ville ne rapporte rien
  };

  // Rejouer tout événement fraîchement ajouté au journal (dédoublonné par seq
  // côté réducteur — cf. gameClient.ts). 7f : annonces ONU disponible /
  // suspendue au passage du seuil de jalons (R-116).
  let lastMilestones = -1;
  // HANDOFF-CHRONIQUES · D1/D3 : contexte de résolution des noms — le pré-état
  // (replayPair, mis à jour AVANT la vue au TurnResult) nomme les unités
  // détruites ; la vision nomme les cases cliquables (D3).
  function contexteChronique(v: GameView): ContexteChronique {
    const moi = myEngineId(v) ?? '';
    const etatPre = get(replayPair)?.statePre ?? null;
    const unite = (id: string) => etatPre?.units[id] ?? v.state?.units[id] ?? null;
    const visibles = new Set<string>(
      moi && v.state ? (v.state.players[moi]?.vision?.visible ?? []) : [],
    );
    return {
      moi,
      nomJoueur: (id) => nomJoueur(id),
      civDe: (id) => v.state?.players[id]?.civId ?? null,
      ville: (cityId) => {
        const c = v.state?.cities[cityId];
        return c ? { nom: c.name ?? c.id, q: c.q, r: c.r, owner: c.owner } : null;
      },
      villes: () =>
        Object.values(v.state?.cities ?? {})
          .filter((c) => c.owner === moi || visibles.has(tileKeyOf(c)))
          .map((c) => ({ nom: c.name ?? c.id, q: c.q, r: c.r, owner: c.owner })),
      unite: (id) => {
        const u = unite(id);
        return u ? { type: u.type, owner: u.owner } : null;
      },
      visible: (hex) => visibles.has(tileKeyOf(hex)),
    };
  }

  const unsubReplay = view.subscribe((v) => {
    const target = CULTURE.milestonesTarget;
    const pid = myEngineId(v);
    const player = pid && v.state ? v.state.players[pid] : null;
    if (player) {
      const m = player.cultureMilestones;
      if (lastMilestones >= 0 && lastMilestones < target && m >= target) {
        pushErrorToast('Nations Unies disponibles ! 20 jalons culturels atteints — construisez-les pour la victoire culturelle.', 'good');
      }
      if (lastMilestones >= target && m < target) {
        const unEnChantier = pid && v.state
          ? Object.values(v.state.cities).some((c) => c.owner === pid && c.production?.item.kind === 'wonder' && c.production.item.id === 'nations_unies')
          : false;
        if (unEnChantier) pushErrorToast('Nations Unies SUSPENDUES — jalons sous 20 (marteaux conservés).', 'bad');
      }
      lastMilestones = m;
    }
    if (v.events.length === 0) return;
    const fresh = v.events.filter((e) => e.seq > lastReplayedSeq);
    if (fresh.length === 0) return;
    lastReplayedSeq = fresh[fresh.length - 1]!.seq;
    // HANDOFF-CHRONIQUES · D1 : mapping des événements → Chronique (même
    // garde `lastReplayedSeq` que le playback — chaque événement une fois).
    pousserEntrees(entreesChronique(fresh, contexteChronique(v), v.turn));
    // BOT-TC (Erik 25/10, L3) : la RÉPONSE du bot à une proposition de paix
    // est affichée EN DIRECT (toast) — la Chroniques la garde (événements
    // publics PeaceAccepted/PeaceRefused).
    for (const e of fresh) {
      if (e.type === 'PeaceAccepted' && (e.from === pid || e.on === pid)) {
        pushErrorToast(
          e.from === pid ? `${nomJoueur(e.on)} ACCEPTE la paix — la guerre est finie.` : `Paix signée avec ${nomJoueur(e.from)}.`,
          'good',
        );
      } else if (e.type === 'PeaceRefused' && e.from === pid) {
        pushErrorToast(`${nomJoueur(e.on)} REFUSE votre proposition de paix.`, 'bad');
      } else if (e.type === 'WarDeclared' && e.on === pid) {
        pushErrorToast(`${nomJoueur(e.from)} vous déclare la GUERRE !`, 'bad');
      }
      // DIPLOMATIE-T2 (Erik 28/10, D1/D5) : la réponse du bot à une NÉGOCIATION
      // privée (acceptation compensée, refus d'offre, échange de techs) est
      // annoncée EN DIRECT — la Chroniques la garde (événements privés).
      else if (e.type === 'PeaceCompensated' && (e.from === pid || e.on === pid)) {
        pushErrorToast(
          e.from === pid ? `${nomJoueur(e.on)} ACCEPTE la paix contre ${e.gold} or — la guerre est finie.` : `Paix signée avec ${nomJoueur(e.from)} contre ${e.gold} or.`,
          'good',
        );
      } else if (e.type === 'PeaceOfferRefused' && e.from === pid) {
        pushErrorToast(`${nomJoueur(e.on)} REFUSE votre paix compensée (${e.gold} or).`, 'bad');
      } else if (e.type === 'TechTraded' && (e.from === pid || e.on === pid)) {
        pushErrorToast(
          e.from === pid ? `${nomJoueur(e.on)} accepte l'échange : ${nomTechCourt(e.techRecue)} livrée.` : `Échange conclu : ${nomTechCourt(e.techRecue)} reçue.`,
          'good',
        );
      } else if (e.type === 'TechTradeRefused' && e.from === pid) {
        pushErrorToast(`${nomJoueur(e.on)} REFUSE l'échange (${nomTechCourt(e.techOfferte)}).`, 'bad');
      }
    }
    // 7h · R-122/R-124 : annonces conseiller (tech de gouvernement),
    // changement de régime et lancement du vaisseau.
    for (const e of fresh) {
      if (e.type === 'TechResearched' && e.player === pid && GOVERNMENT_TECHS.includes(e.tech)) {
        const regime = GOVERNMENT_TECH_NAMES[e.tech] ?? e.tech;
        pushErrorToast(`Conseiller : ${e.tech} découverte — adoptez ${regime} SANS Anarchie (menu Gouvernement).`, 'good');
        // REGIMES-MODALE (D1) : la modale rend la fenêtre R-122 VISIBLE
        // (une fois par complétion — même garde `lastReplayedSeq`).
        showRegimesModale = true;
      }
      if (e.type === 'GovernmentChanged') {
        pushErrorToast(
          e.anarchy
            ? 'Changement de gouvernement — ANARCHIE pendant 1 tour (rendements à zéro).'
            : 'Nouveau gouvernement adopté sans Anarchie.',
          e.anarchy ? 'bad' : 'good',
        );
      }
      if (e.type === 'Launch') {
        pushErrorToast(
          e.player === pid ? 'Vaisseau spatial lancé !' : `${nomJoueur(e.player)} a lancé son Vaisseau spatial…`,
          e.player === pid ? 'good' : 'bad',
        );
      }
      if (e.type === 'EconomyMilestone' && e.player === pid) {
        // 7l · R-136 : palier économique franchi — annonce (récompense appliquée).
        pushErrorToast(`Palier économique ${e.threshold.toLocaleString('fr-FR')} or : ${e.label} !`, 'good');
      }
      if (e.type === 'EconomyMilestone' && e.reward === 'worldBank' && e.player !== pid) {
        pushErrorToast(`${nomJoueur(e.player)} a débloqué la Banque mondiale… (victoire économique)`, 'bad');
      }
      // 7m · R-139/C13 : frappe nucléaire — annonce différenciée tireur/victime.
      if (e.type === 'NukeLaunched' && e.outcome === 'detonated') {
        pushErrorToast(
          e.owner === pid ? 'Votre frappe nucléaire a détoné — vos adversaires sont prévenus (pénalité de jalon 🔶).' : `☢️ Une ICBM de ${nomJoueur(e.owner)} a détoné sur nos positions !`,
          e.owner === pid ? 'info' : 'bad',
        );
      }
      if (e.type === 'NukeLaunched' && e.outcome === 'intercepted' && e.owner !== pid) {
        pushErrorToast('Missile intercepté par notre Défense SDI ! (R-141)', 'good');
      }
      if (e.type === 'CityNuked' && e.owner === pid) {
        pushErrorToast(`☢️ ${e.cityId} a été frappée : population ${e.popAfter}, ${e.buildingsDestroyed.length} bâtiment(s) détruit(s).`, 'bad');
      }
    }
    playback.enqueue(fresh);
  });

  // ---------------------------------------------------------------------
  // Actions (L3) : décision de clic pure → ordres soumis au serveur.
  // ---------------------------------------------------------------------

  let canvasApi: { centerOnHex(hex: Hex): void; centerOnUnit(unitId: string): void; hexEcran(hex: Hex): { x: number; y: number } | null; centrerSurMonde(x: number, y: number): void; poseCamera(): { x: number; y: number; scale: number }; dimsVue(): { w: number; h: number }; bornesMonde(): { x: number; y: number; w: number; h: number }; centerOnHexAnime(hex: Hex, dureeMs: number): void } | null = $state(null);

  // 7m · R-139 : ciblage d'ICBM — `nukeArmed` vit dans l'UiState (le clic
  // carte produit alors un `nukeTarget`) ; la cible pressentie attend la
  // confirmation explicite (modale) avant l'ordre `Launch` (irréversible).
  const nukeArmed = $derived($ui.nukeArmed ?? null);
  let nukePending = $state<Hex | null>(null);
  function armNuke(unitId: string): void {
    ui.set({ selectedUnitId: unitId, selectedCityId: null, draft: null, nukeArmed: unitId });
    nukePending = null;
  }
  function cancelNuke(): void {
    ui.update((u) => ({ ...u, nukeArmed: null }));
    nukePending = null;
  }
  function confirmNuke(): void {
    const unitId = get(ui).nukeArmed;
    if (unitId && nukePending) {
      client.submitOrder({ type: 'Launch', unitId, target: { q: nukePending.q, r: nukePending.r } });
    }
    cancelNuke();
  }

  // GESTE-ARMEE (04/11) · D1 : le geste CivRev en 3 temps — le mode vit dans
  // l'UiState (`armyDraft`, miroir `nukeArmed`) ; les clics candidat/rendez-
  // vous arrivent en `armyPick`/`armyRally` depuis `clickAction`. La soumission
  // est l'ordre canon `FormArmy` : le serveur tranche (OrderAck), le moteur
  // fusionne à la résolution (R-44).
  function armFormArmy(unitId: string): void {
    ui.set({ selectedUnitId: unitId, selectedCityId: null, draft: null, nukeArmed: null, armyDraft: { chef: unitId, coequipiers: [] } });
  }
  function cancelFormArmy(): void {
    ui.update((u) => ({ ...u, armyDraft: null }));
  }
  function handleArmyPick(unitId: string): void {
    const d = get(ui).armyDraft;
    if (!d || unitId === d.chef) return;
    const coequipiers = d.coequipiers.includes(unitId)
      ? d.coequipiers.filter((c) => c !== unitId)
      : d.coequipiers.length < 2 ? [...d.coequipiers, unitId] : d.coequipiers;
    ui.update((u) => ({ ...u, armyDraft: { chef: d.chef, coequipiers } }));
  }
  function handleArmyRally(hex: Hex): void {
    const d = get(ui).armyDraft;
    const state = get(view).state;
    if (!d || d.coequipiers.length !== 2 || !state) return;
    // Le moteur ne déplace pas les membres (miroir botPolicy 'converger') :
    // chaque membre reçoit son Move (BFS client) — le chef déjà au rendez-
    // vous ne bouge pas. L'exemption R-44 autorise l'entrée sur la case de
    // rendez-vous occupée par un co-membre.
    for (const mvt of mouvementsVersRally(state, [d.chef, ...d.coequipiers], hex)) {
      client.submitOrder({ type: 'Move', unitId: mvt.unitId, path: mvt.path });
    }
    client.submitOrder({ type: 'FormArmy', members: [d.chef, d.coequipiers[0]!, d.coequipiers[1]!], rally: { q: hex.q, r: hex.r } });
    ui.update((u) => ({ ...u, armyDraft: null }));
  }
  /** Avertissement SDI : la cible pressentie est-elle une ville visible à SDI ? */
  const nukeSdiWarning = $derived.by(() => {
    if (!nukePending || !$view.state) return null;
    const city = Object.values($view.state.cities).find((c) => c.q === nukePending!.q && c.r === nukePending!.r);
    return city && city.buildings.includes('sdi')
      ? `⚠ ${city.id} est protégée par une Défense SDI — interception GARANTIE si la ville est visée (R-141). Cibler une case ADJACENTE contourne le bouclier… et frappe son rayon.`
      : null;
  });

  function handleAction(action: ClickAction): void {
    switch (action.kind) {
      case 'selectUnit':
        // CORRECTIFS-SELECTION (schéma d'Erik du 08/09) : le clic gauche
        // SÉLECTIONNE UNIQUEMENT — aucun brouillon armé, la programmation
        // passe par le clic droit (destination).
        ui.set({ selectedUnitId: action.unitId, selectedCityId: null, draft: null });
        break;
      case 'selectCity':
        ui.set({ selectedUnitId: null, selectedCityId: action.cityId, draft: null });
        break;
      case 'deselect':
        selectNothing(ui);
        break;
      case 'moveDraft':
        // Clic droit = DESTINATION du déplacement : chemin complet soumis.
        client.submitOrder({ type: 'Move', unitId: action.unitId, path: action.path });
        // Erik 06/11 : destination confirmée = la sélection LIBÈRE l'unité.
        // Cyclage auto ACTIVÉ : bascule sur la prochaine unité disponible
        // (caméra glissante — la programmation FLUIDITE-SELECTION) ; sinon,
        // ou fin de file : tout se désélectionne.
        if (cyclageAuto) cyclerUnite(false);
        // Garde : jamais l'unité programmée encore sélectionnée après confirmation.
        if (get(ui).selectedUnitId === action.unitId) selectNothing(ui);
        break;
      case 'cancelOrder':
        // Clic droit sans destination valide : purge unifiée (M2).
        handleCancelOrder(action.unitId);
        break;
      case 'setWorkedTile':
        client.submitOrder({ type: 'SetWorkedTile', cityId: action.cityId, tile: action.tile });
        break;
      case 'nukeTarget':
        // 7m · R-139 : cible pressentie — la confirmation reste à l'écran.
        nukePending = action.hex;
        break;
      case 'armyPick':
        // GESTE-ARMEE · D1-2 : choix/retrait (toggle) d'un coéquipier candidat.
        handleArmyPick(action.unitId);
        break;
      case 'armyRally':
        // GESTE-ARMEE · D1-3 : rendez-vous posé — ordre canon FormArmy soumis.
        handleArmyRally(action.hex);
        break;
      case 'none':
        break;
    }
  }

  function confirmDraft(): void {
    const d = get(ui).draft;
    if (!d || d.path.length === 0) return;
    client.submitOrder({ type: 'Move', unitId: d.unitId, path: d.path });
    // Le brouillon reste armé (vide) sur la même unité : enchaîner un autre
    // ordre de déplacement ne demande pas de re-sélection.
    ui.update((u) => ({ ...u, draft: { unitId: d.unitId, path: [] } }));
  }

  /**
   * Clic droit (CORRECTIFS-SELECTION — schéma d'Erik du 08/09) : avec une
   * unité amie sélectionnée, le clic droit est la DESTINATION du déplacement
   * (chemin complet soumis) ; sans destination valide, il annule l'ordre
   * courant de l'unité (purge unifiée M2).
   */
  function handleRightClick(hex: Hex): void {
    // 7m · R-139 : ciblage ICBM armé — le clic droit reste le ciblage.
    if (get(ui).nukeArmed) return;
    // GESTE-ARMEE : en mode formation, le clic droit est inerte (le rendez-
    // vous se pose au clic gauche pré-vérifié ; pas d'annulation parasite).
    if (get(ui).armyDraft) return;
    handleAction(rightClickAction(get(view), get(ui), hex));
  }

  // GESTE-ARMEE rév. 2 (retour d'Erik du 04/11) : la proposition AUTOMATIQUE
  // — ≥ 3 unités du même type programmées pour finir au même endroit (ou déjà
  // co-localisées) → le jeu demande la formation, refusable ; au-delà de 3,
  // sélection par clic. Ignorances par clé type|case, expirées au changement
  // de tour (la clé porte le tour).
  let propositionsIgnorees = $state<Set<string>>(new Set());
  const propositionsArmee = $derived.by<PropositionArmeeT[]>(() =>
    propositionsArmees($view).filter((p) => !propositionsIgnorees.has(cleProposition($view.turn, p))),
  );
  function cleProposition(tour: number, p: PropositionArmeeT): string {
    return `${tour}|${p.type}|${p.rally.q},${p.rally.r}`;
  }
  function ignorerPropositionArmee(p: PropositionArmeeT): void {
    propositionsIgnorees = new Set([...propositionsIgnorees, cleProposition($view.turn, p)]);
  }
  function formerArmeeProposee(membres: string[], rally: { q: number; r: number }): void {
    // Les Move programmés persistent (le FormArmy n'est pas leur sujet) : la
    // fusion se produit à la résolution quand les trois sont au rendez-vous.
    const type = $view.state?.units[membres[0]!]?.type ?? '';
    client.submitOrder({ type: 'FormArmy', members: [membres[0]!, membres[1]!, membres[2]!], rally: { q: rally.q, r: rally.r } });
    ignorerPropositionArmee({ type, rally, membres: [] });
  }

  // ---------------------------------------------------------------------
  // Fin de tour : confirmation si des unités n'ont aucun ordre (Phase 5 L1).
  // ---------------------------------------------------------------------

  let showIdleDialog = $state(false);
  // REGLAGES-CALIBRAGE (Erik 29/09) : le menu porte la position des unités
  // pour Voir (centrage zoom préservé) et l'index courant pour Suivant.
  let idleUnits = $state<Array<{ id: string; label: string; pos: string; q: number; r: number }>>([]);
  let idleIndex = $state(0);
  // 7l · C7 · R-130 (rév.) : villes avec une RÉSERVE de marteaux sans projet —
  // le joueur DOIT choisir un projet (dialogue forcé, miroir « unités sans ordre »).
  let salvageCities = $state<Array<{ id: string; amount: number }>>([]);

  // ---------------------------------------------------------------------
  // 7o · R-154 : choix ANGKOR WAT (artefact activé — merveille gratuite au
  // choix : édifice + ville). Modale auto-ouverte tant qu'un droit est en
  // attente ; « Décider plus tard » la referme (le droit subsiste).
  // ---------------------------------------------------------------------

  let angkorWonder = $state<string | null>(null);
  let angkorCity = $state<string | null>(null);
  let angkorDismissed = $state(false);

  function myAngkorPending(v: GameView | null, pid: string | null): boolean {
    return !!v?.state && !!pid && v.state.pendingArtefactChoices.some((c) => c.player === pid);
  }

  function confirmAngkor(): void {
    if (!angkorWonder || !angkorCity) return;
    client.chooseWonder(angkorCity, angkorWonder);
    angkorDismissed = true;
    angkorWonder = null;
    angkorCity = null;
  }

  /**
   * BLOCAGE-NAVIGATION (Erik 05/10 · D1/D2) — le clic sur le bouton bloqué
   * « Fin de tour bloquée (n) » OUVRE le menu fautif : TechTree (arbre
   * technologique, ex-ResearchPanel) si un
   * blocage recherche existe, sinon PanneauVille de la première ville
   * fautive (tri R-81 par id — menuAOuvrir). « Les deux → Recherche
   * d'abord. » Le motif pédagogique (toasts) reste affiché en complément
   * (option 1 HANG-LOCAL conservée). D4 : la résolution ne passe PAS ici —
   * le comportement actuel (sélection + centrage, pas d'ouverture) est
   * inchangé.
   */
  function ouvrirMenuBlocage(): void {
    const v = get(view);
    const id = myEngineId(v);
    const blocages = v.state && id ? blocagesFinDeTour(v.state, id, v.orders) : [];
    for (const b of blocages) pushErrorToast(libelleBlocageFinDeTour(v.state!, b), 'bad');
    const cible = menuAOuvrir(blocages);
    if (!cible) return;
    if (cible.kind === 'recherche') {
      showResearch = true;
      return;
    }
    const ville = v.state?.cities[cible.cityId];
    if (!ville) return;
    ui.set({ selectedUnitId: null, selectedCityId: ville.id, draft: null });
    canvasApi?.centerOnHex({ q: ville.q, r: ville.r });
  }

  /**
   * BLOCAGE-NAVIGATION (Erik 05/10 · D3) — flèches ⟵ ⟶ de l'en-tête de
   * PanneauVille : ville suivante/précédente de l'empire (ordre R-81 par
   * id, cyclique — villeVoisine), recentrage caméra SANS changer le zoom.
   * Utilisable en permanence (blocage ou non) ; depuis n'importe quelle
   * ville affichée (les flèches suivent la sélection au clic carte).
   */
  function naviguerVille(delta: 1 | -1): void {
    const v = get(view);
    const id = myEngineId(v);
    if (!v.state || !id) return;
    const ids = Object.values(v.state.cities)
      .filter((c) => c.owner === id)
      .map((c) => c.id);
    const cibleId = villeVoisine(ids, get(ui).selectedCityId ?? '', delta);
    const ville = cibleId ? v.state.cities[cibleId] : undefined;
    if (!ville) return;
    ui.set({ selectedUnitId: null, selectedCityId: ville.id, draft: null });
    canvasApi?.centerOnHex({ q: ville.q, r: ville.r });
  }

  function requestEndTurn(): void {
    const v = get(view);
    // FIN-DE-TOUR-PRODUCTION (18/09) : même prédicat que le serveur —
    // impossible d'envoyer un EndTurn bloqué (production/recherche manquantes,
    // résiduels compris : réserve C7, scienceStored d'une hutte recherche).
    const id = myEngineId(v);
    const blocages = v.state && id ? blocagesFinDeTour(v.state, id, v.orders) : [];
    if (blocages.length > 0) {
      for (const b of blocages) pushErrorToast(libelleBlocageFinDeTour(v.state!, b), 'bad');
      return;
    }
    const ids = unitsWithoutOrders(v);
    const salvage =
      v.state && myEngineId(v)
        ? Object.values(v.state.cities)
            .filter((c) => c.owner === myEngineId(v) && c.pendingSalvage > 0 && !c.production)
            .map((c) => ({ id: c.id, amount: c.pendingSalvage }))
        : [];
    if (ids.length === 0 && salvage.length === 0) {
      client.endTurn();
      return;
    }
    if (!v.state) {
      client.endTurn();
      return;
    }
    idleUnits = ids.map((id) => {
      const u = v.state!.units[id]!;
      return { id, label: u.type, pos: `(${u.q},${u.r})`, q: u.q, r: u.r };
    });
    idleIndex = 0;
    salvageCities = salvage;
    showIdleDialog = true;
  }

  /**
   * REGLAGES-CALIBRAGE (Erik 29/09) — boutons Voir / Suivant du menu
   * « unités sans ordre » : sélectionne l'unité (même pipeline que le clic
   * carte → panneau unité) et centre l'écran sur sa case via `centerOnHex`
   * (journal cliquable REPLAY-RESOLUTION) — le zoom courant est PRÉSERVÉ.
   * Liste recalculée à chaque ouverture (jamais stale) ; unité hors vision
   * impossible (tout l'empire est visible). Ordre déterministe de la liste
   * (R-81, `unitsWithoutOrders`).
   */
  function voirUniteSansOrdre(index: number): void {
    const u = idleUnits[index];
    if (!u) return;
    idleIndex = index;
    ui.set({ selectedUnitId: u.id, selectedCityId: null, draft: null });
    canvasApi?.centerOnHex({ q: u.q, r: u.r });
  }

  function suivantUniteSansOrdre(): void {
    if (idleUnits.length === 0) return;
    voirUniteSansOrdre((idleIndex + 1) % idleUnits.length);
  }

  /**
   * RÉVISION (Erik 04/10) — badge « Unités en attente d'ordres » cliquable :
   * chaque clic sélectionne l'unité SUIVANTE sans ordre (ordre déterministe
   * R-81, recalculé à chaque clic — jamais stale) et centre l'écran sur sa
   * case SANS changer le zoom (centerOnHex). Liste vide = no-op (le badge
   * n'est de toute façon rendu que si `attenteOrdres > 0`).
   */
  let attenteCyclable = 0;
  function cyclerUniteAttente(): void {
    const v = get(view);
    const ids = unitsWithoutOrders(v);
    if (ids.length === 0 || !v.state) return;
    const index = attenteCyclable % ids.length;
    const u = v.state.units[ids[index]!]!;
    attenteCyclable = (index + 1) % ids.length;
    ui.set({ selectedUnitId: u.id, selectedCityId: null, draft: null });
    canvasApi?.centerOnHex({ q: u.q, r: u.r });
  }

  function confirmEndTurn(): void {
    showIdleDialog = false;
    client.endTurn();
  }

  /**
   * CORRECTIFS-SELECTION · M2 — annulation UNIFIÉE (une seule voie de purge) :
   * Échap, le clic sur le panneau ou toute autre voie passent ici. Le
   * brouillon UI ET l'ordre soumis de la même unité partent ENSEMBLE —
   * sinon l'un des deux pools de rendu laissait une flèche orpheline
   * (le corps sans la pointe, ou l'inverse).
   */
  function cancelDraft(): void {
    const d = get(ui).draft;
    if (d) {
      const { ordreExistant } = annulationOrdre(get(view), get(ui), d.unitId);
      ui.update((u) => ({ ...u, draft: null }));
      if (ordreExistant) client.cancelOrderFor(d.unitId);
      return;
    }
    ui.update((u) => ({ ...u, draft: null }));
  }

  /** « Annuler l'ordre » (panneau unité) — même purge unifiée que cancelDraft. */
  function handleCancelOrder(unitId: string): void {
    const { ordreExistant, draft } = annulationOrdre(get(view), get(ui), unitId);
    ui.update((u) => ({ ...u, draft }));
    if (ordreExistant) client.cancelOrderFor(unitId);
  }

  // ---------------------------------------------------------------------
  // REPLAY-RESOLUTION (D3/D4) — mode relecture du dernier tour résolu.
  // L'état RENDU devient un état dérivé (clone du pré-résolution) sur lequel
  // le playback applique les événements AU FUR ET À MESURE ; l'état
  // autoritaire du store n'est jamais muté. Pan/zoom restent libres, clic =
  // accélérer, Échap/bouton = quitter (retour immédiat à l'état réel).
  // ---------------------------------------------------------------------
  let etatReplay = $state<GameState | null>(null);
  let replayActif = $state(false);

  function demarrerReplay(): void {
    const paire = get(replayPair);
    if (!paire || playbackActive || replayActif) return;
    selectNothing(ui); // aucune sélection pendant la relecture
    vueVille.set(null); // la vue ville n'a pas de sens sur le pré-état
    const etat = cloneEtatReplay(paire.statePre);
    playback.reset();
    // Chaque événement rejoué applique son effet AU CLONE (sprite détruit à
    // l'événement, drapeau de ville, PV) — surcouche D3.
    playback.onEvenement = (ev) => appliquerEvenement(etat, ev);
    etatReplay = etat;
    replayActif = true;
    playback.enqueue(paire.events);
  }

  /** Quitter la relecture (fin de file, Échap, bouton, nouveau tour, resync). */
  function terminerReplay(): void {
    if (!replayActif && etatReplay === null) {
      playback.onEvenement = null;
      return;
    }
    playback.reset();
    playback.onEvenement = null;
    etatReplay = null;
    replayActif = false;
  }

  // Fin de file → retour automatique à l'état réel (D4) — onPlaybackActive
  // bascule à false quand la file d'événements est épuisée.
  function onPlaybackActiveChange(active: boolean): void {
    playbackActive = active;
    if (!active && replayActif) terminerReplay();
  }

  // ---------------------------------------------------------------------
  // RAPPORT-ENGAGEMENT (L2) — popover « sommaire de case » (demande d'Erik
  // du 30/09). Les cases à événements de combat du tour (paires pré-état de
  // REPLAY-RESOLUTION — déjà filtrées fog) ouvrent le popover au clic, après
  // résolution ET pendant la relecture. Agrégation calculée À L'OUVERTURE,
  // mise en cache par tour (D7 — purge à chaque nouveau TurnResult).
  // ---------------------------------------------------------------------
  let rapportHex = $state<Hex | null>(null);
  let cacheRapports = new Map<string, ResumeCase>();
  let mapArea = $state<HTMLDivElement | null>(null);
  // Nouveau tour résolu → cache périmé + popover fermé (les PV changent).
  $effect(() => {
    void $replayPair;
    cacheRapports = new Map();
    rapportHex = null;
  });
  const casesRapport = $derived(casesDeCombat($replayPair?.events ?? []));
  // UI-JEU-T2 · §1.6 : ligne « ⚔ n combats ce tour » du Journal — le clic
  // ouvre le rapport (popover RAPPORT-ENGAGEMENT) de la DERNIÈRE case de
  // combat du tour (même mécanique que le clic case, D4 : rien de nouveau).
  const nbCombatsCeTour = $derived(casesRapport.size);
  const derniereCombat = $derived(derniereCaseDeCombat($replayPair?.events ?? []));
  function ouvrirDernierCombat(): void {
    if (derniereCombat) ouvrirRapport(derniereCombat);
  }
  const resumeRapport = $derived.by(() => {
    if (!rapportHex) return null;
    const paire = $replayPair;
    if (!paire) return null;
    const cle = `${rapportHex.q},${rapportHex.r}`;
    let r: ResumeCase | null | undefined = cacheRapports.get(cle);
    if (r === undefined) {
      r = resumesDeCase(paire.events, rapportHex, paire.statePre, $view.state);
      if (r) cacheRapports.set(cle, r);
    }
    return r;
  });
  /** Bascule : re-clic sur la même case = fermeture. */
  function ouvrirRapport(hex: Hex): void {
    rapportHex = rapportHex && rapportHex.q === hex.q && rapportHex.r === hex.r ? null : hex;
  }
  // HANDOFF-CHRONIQUES · D5 : clic d'une entrée combat de la Chronique —
  // recentrage (zoom préservé) puis ouverture du popover RAPPORT-ENGAGEMENT.
  function ouvrirCombatChronique(hex: Hex): void {
    canvasApi?.centerOnHex(hex);
    rapportHex = hex;
  }
  // HANDOFF-CHRONIQUES · D6 : menu Paramètres — héberge le journal de
  // débogue (Journal.svelte, coordonnées et centrage conservés TEL QUEL).
  let showParametres = $state(false);
  /** D3 — « ⟲ Rejouer ce combat » : recentrage (zoom préservé) + relecture ;
   *  si la relecture est déjà active, recentrage seul. */
  function rejouerCombat(): void {
    if (!rapportHex) return;
    canvasApi?.centerOnHex(rapportHex);
    if (!replayActif) demarrerReplay();
    rapportHex = null;
  }
  const peutRejouer = $derived(!!$replayPair);
  /** Infos d'affichage par participant (logo or, faction, couleur, hpMax). */
  const infosRapport = $derived.by(() => {
    const map: Record<string, { nomUnite: string; nomFaction: string; logo: string | null; logoEchelle: number; couleur: string; hpMax: number }> = {};
    if (!resumeRapport) return map;
    for (const p of resumeRapport.participants) {
      const barbare = p.owner === BARBARIAN_ID;
      const civId = $view.state?.players[p.owner]?.civId;
      const joueur = $view.players.find((x) => x.engineId === p.owner);
      const faction = barbare
        ? 'Barbare'
        : civId && civId !== 'neutre'
          ? civName(civId)
          : (joueur?.name ?? p.owner);
      const nation = nationDe(barbare ? 'barbare' : civId);
      const connu = p.type !== '?';
      map[p.unitId] = {
        nomUnite: connu ? unitType(p.type).name : '?',
        nomFaction: faction,
        logo: nation?.logo ?? null,
        logoEchelle: nation?.logoEchelle ?? 1,
        couleur: `#${playerColor(p.owner).toString(16).padStart(6, '0')}`,
        hpMax: connu ? unitType(p.type).hpMax : 3,
      };
    }
    return map;
  });
  /** Ancrage du popover : centré sur la case, borné au viewport (flip si bas). */
  const posRapport = $derived.by(() => {
    if (!rapportHex || !canvasApi) return null;
    const p = canvasApi.hexEcran(rapportHex);
    if (!p) return null;
    const LARG = 340;
    const HAUT_EST = 320; // estimation — le flip exact est 🔶 à l'œil
    const w = mapArea?.clientWidth ?? 800;
    const h = mapArea?.clientHeight ?? 600;
    const x = Math.max(8, Math.min(w - LARG - 8, p.x - LARG / 2));
    const y = p.y + 30 + HAUT_EST <= h ? p.y + 30 : Math.max(8, p.y - 18 - HAUT_EST);
    return { x, y };
  });
  // RAPPORT-ENGAGEMENT — hook de TEST (dev uniquement, miroir des hooks
  // __game du canvas) : injecte une paire pré-état/événements forgée pour
  // les vérifications GUI du popover (mêlée 3 nations, destruction…) sans
  // dépendre d'un combat réel. Jamais en prod.
  $effect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__rapport = {
      inject: (events: GameEvent[], preEtat: GameState, tour = 12) =>
        replayPair.set({ statePre: preEtat, events, tour }),
      purge: () => replayPair.set(null),
    };
    // HANDOFF-CHRONIQUES · L3 : hook de TEST (dev uniquement, miroir
    // __rapport) — injecte des événements forgés dans le mapping de la
    // Chronique (vérifications GUI des catégories sans partie longue).
    // Jamais en prod.
    (window as unknown as Record<string, unknown>).__chroniques = {
      inject: (events: GameEvent[]) => {
        const entrees = entreesChronique(events, contexteChronique(get(view)), get(view).turn);
        pousserEntrees(entrees);
        return entrees.map((e) => e.id);
      },
      purge: () => resetChronique(),
    };
  });

  // ---------------------------------------------------------------------
  // Dérivés d'affichage
  // ---------------------------------------------------------------------

  let playbackActive = $state(false);
  const busy = $derived($view.phase === 'resolving' || playbackActive);

  // Phase 6 L3 : overlay des rendements N/P/C — cycle 3 états (Phase 7b) :
  // 0 masqué → 1 affiché → 2 affiché SANS villes/armées (lire les rendements
  // sous les entités) → 0.
  // Chantier V1 (L3) : rendu 3D du terrain (option B hybride) — flag de repli
  // DÉFAUT DÉSACTIVÉ (rendu 2D conservé jusqu'à l'acceptation visuelle d'Erik).
  // Pivot du 11/09 : le 3D est mis de côté derrière le DRAPEAU UNIQUE
  // `config.rendu3d` (lib/config.ts) — à false : bouton non rendu, préférence
  // locale ignorée (le jeu force le 2D), bascule inerte. À true : historique.
  let rendu3d = $state(
    typeof localStorage !== 'undefined' && rendu3dAutorise(localStorage.getItem('rendu3d')),
  );
  function basculerRendu3d(): void {
    if (!bascule3dAutorisee()) return;
    rendu3d = !rendu3d;
    localStorage.setItem('rendu3d', rendu3d ? '1' : '0');
  }

  // UI-JEU-T3 · D4 : le cycle 3 états (Phase 7b) vit dans le store PERSISTANT
  // filtresCarte (panneau de minimap) — le bouton du calque dev a disparu,
  // la fonction est inchangée.
  const showYields = $derived($filtresCarte.rendements > 0);
  const hideEntities = $derived($filtresCarte.rendements === 2);

  // Phase 7a : menu de choix technologique (R-85).
  let showResearch = $state(false);
  // 7h · R-121/R-122 : menu de gouvernement + bandeau d'Anarchie.
  let showGovernment = $state(false);
  // REGIMES-MODALE (D1) : ouverte à la complétion d'une tech de gouvernement,
  // rejetable — ne bloque jamais le tour.
  let showRegimesModale = $state(false);
  // CHAT-SOCLE (D5) : onglet de la colonne droite — Chroniques par défaut.
  let ongletColonne = $state<'chroniques' | 'chat'>('chroniques');
  // DIPLOMATIE-T1 · D3 : confirmation « Déclarer la guerre » (cible = pastille).
  let declarationGuerre = $state<{ id: string; nom: string } | null>(null);
  // BOT-TC (Erik 25/10, L3) : confirmation « Proposer la paix » (miroir).
  let propositionPaix = $state<{ id: string; nom: string } | null>(null);
  // DIPLOMATIE-T2 (Erik 28/10, D5) : modale de NÉGOCIATION (paix compensée +
  // échange de techs) — ouverte depuis la pastille de nation (bouton « 🤝 »).
  let negociationCible = $state<{ id: string; nom: string; enGuerre: boolean; defeated: boolean } | null>(null);
  // OFFICIALISATION (30/10, D1) : ouverture depuis une bulle de Zii — section
  // mise en avant (paix en guerre, sinon techs). MÊME état que la pastille :
  // zéro modale dupliquée (L3).
  let negociationSection = $state<'paix' | 'techs' | null>(null);
  function officieliserDepuisChat(engineId: string, intention: string): void {
    const a = adversairesDetail.find((x) => x.id === engineId);
    if (!a) return;
    negociationSection = sectionSuggeree(intention, a.enGuerre);
    negociationCible = { id: a.id, nom: a.nom, enGuerre: a.enGuerre, defeated: a.defeated };
  }
  const myGovernment = $derived.by(() => {
    const id = myEngineId($view);
    return (id && $view.state ? $view.state.players[id]?.government : null) ?? 'despotisme';
  });
  const myInAnarchy = $derived.by(() => {
    const id = myEngineId($view);
    const p = id && $view.state ? $view.state.players[id] : null;
    return !!p && typeof p.anarchyUntil === 'number' && $view.turn < p.anarchyUntil;
  });

  // 7n · R-145 : badge civilisation + ÈRE (compage — R-147) du joueur, civ
  // adverse PUBLIQUE (canon) et traits actifs (tooltips — traits inactifs
  // mentionnés, R-146).
  const ERA_LABELS: Record<string, string> = {
    ancienne: 'Ère Ancienne',
    medievale: 'Ère Médiévale',
    industrielle: 'Ère Industrielle',
    moderne: 'Ère Moderne',
  };
  const eraLabel = (era: string): string => ERA_LABELS[era] ?? era;
  const myCivId = $derived.by(() => {
    const id = myEngineId($view);
    return (id && $view.state ? $view.state.players[id]?.civId : null) ?? 'neutre';
  });
  const myEra = $derived.by(() => {
    const id = myEngineId($view);
    return (id && $view.state ? $view.state.players[id]?.era : null) ?? 'ancienne';
  });
  // AUDIO-2B : UN point de câblage — l'ère du joueur portée par l'état filtré
  // (fog canon, jamais celle d'un rival) pilote le thème de partie. Même ère
  // re-broadcastée = aucune action (D4) ; montage = ère actuelle directe (D5).
  const audio = obtenirServiceAudioApp();
  $effect(() => {
    audio.entrerEcran('partie', { ere: myEra as EreJoueur });
  });
  const myCivTraits = $derived(myCivId === 'neutre' ? [] : activeTraitsOf({ civId: myCivId, era: myEra }));
    const myCivTooltip = $derived.by(() => {
    if (myCivId === 'neutre') return 'Partie sans civilisation (7n : choix au lobby)';
    const lines = [`${civName(myCivId)} (${civLeader(myCivId)})`];
    for (const t of myCivTraits) lines.push(`${t.inactif ? '○ (inactif) ' : '• '}${t.label}`);
    return lines.join(String.fromCharCode(10));
  });
  // CARTE-MULTI : nom lisible d'un joueur (humain « Alice », bot « Bot 3 »)
  // — civ affichée quand connue. Retombe sur l'id brut (états migrés).
  function nomJoueur(engineId: string): string {
    const info = $view.players.find((x) => x.engineId === engineId);
    const civ = $view.state?.players[engineId]?.civId ?? 'neutre';
    if (!info) return civ !== 'neutre' ? civName(civ) : engineId;
    return civ !== 'neutre' ? `${info.name} (${civName(civ)})` : info.name;
  }
  // DIPLOMATIE-T2 : nom lisible d'une tech (toasts de négociation).
  function nomTechCourt(techId: string): string {
    return TECHS[techId]?.name ?? techId;
  }
  const oppCivId = $derived.by(() => {
    const id = myEngineId($view);
    const other = id && $view.state ? Object.keys($view.state.players).find((p) => p !== id) : null;
    return (other && $view.state ? $view.state.players[other]?.civId : null) ?? 'neutre';
  });
  // CARTE-MULTI : suffixe du bandeau — « Adversaire : X » à 2 sièges
  // (inchangé), « Adversaires : X · Y · Z » à 3+ (une entrée par joueur).
  const adversairesListe = $derived.by(() => {
    const id = myEngineId($view);
    if (!id || !$view.state) return [];
    const others = Object.keys($view.state.players).filter((p) => p !== id).sort();
    // Retour Erik 28/10 (JEV-FUMEE-LOBBY) : impossible de repérer Jev dans le
    // bandeau (« Adversaires : Jev 🤖 · Grèce… » ne dit pas QUELLE couleur il
    // porte sur la carte). Le bandeau porte désormais la PASTILLE DE COULEUR
    // de chaque adversaire — exactement celle de ses bannières en carte
    // (paletteId → factions4, miroir de paletteDe du rendu) ; la pastille de
    // nation porte en plus un badge 🤖 visible sans survol pour Jev.
    const liste = others.map((p) => {
      const info = $view.players.find((x) => x.engineId === p);
      const civ = $view.state!.players[p]?.civId ?? 'neutre';
      const base = civName(civ);
      const palette = FACTIONS4[paletteDe(p)];
      const jev = info?.jev === true || (info?.name ?? '').startsWith('Jev');
      // Bots : « Bot 3 : civ » — humains : la civ seule (lisibilité historique).
      const label = info?.bot && !jev ? `${info.name} : ${base}` : base;
      return { id: p, label, couleur: palette?.base ?? '#6E6E74', nomPalette: palette?.nom ?? '', jev };
    });
    return liste;
  });
  // UI-JEU-T2 · §1.5 → RÉVISION CHRONIQUES (Erik 04/10) : le détail des
  // adversaires quitte le panneau de la colonne pour les PASTILLES de
  // nations à gauche du médaillon (survol = détail ; régime + élimination
  // ajoutés). Ordre stable par engineId.
  const adversairesDetail = $derived.by(() => {
    const id = myEngineId($view);
    if (!id || !$view.state) return [];
    return Object.keys($view.state.players)
      .filter((p) => p !== id)
      .sort()
      .map((p) => {
        const info = $view.players.find((x) => x.engineId === p);
        const joueur = $view.state!.players[p];
        const civ = joueur?.civId ?? 'neutre';
        // DIPLOMATIE-T1 · D1/D3 : l'état de guerre est PUBLIC (diplomacy.war).
        const enGuerre = ($view.state!.diplomacy?.war ?? []).some(
          ([x, y]) => (x === id && y === p) || (x === p && y === id),
        );
        return {
          id: p,
          nom: info?.name ?? p,
          bot: !!info?.bot,
          jev: info?.jev === true || (info?.name ?? '').startsWith('Jev'),
          // BOT-TD : difficulté des bots (Welcome) — « Bot 🤖 · Difficile ».
          difficulte: $view.botDifficulte,
          civ,
          era: joueur?.era ?? 'ancienne',
          government: joueur?.government ?? 'despotisme',
          defeated: joueur?.defeated === true,
          enGuerre,
        };
      });
  });

  // 7l · R-134 : trésorerie + GPT net (somme des villes focus Or — miroir du
  // moteur : conversion R-90 × Troyes/Internet C10 × Settle Explorateur) et
  // progression vers le prochain palier économique (R-136).
  const myTreasury = $derived.by(() => {
    const v = $view;
    const id = myEngineId(v);
    return id && v.state ? (v.state.players[id]?.treasury ?? 0) : 0;
  });
  const myEconomy = $derived.by(() => {
    const v = $view;
    const id = myEngineId(v);
    const player = id && v.state ? v.state.players[id] : null;
    if (!player || !v.state) return { treasury: 0, gpt: 0, next: null as ReturnType<typeof nextEconomyMilestone> };
    const allTechs = allKnownTechs(v.state);
    const empireMult = empireGoldMultOf(Object.values(v.state.cities), id!, allTechs);
    let gpt = 0;
    for (const c of Object.values(v.state.cities)) {
      if (c.owner !== id) continue;
      // Miroir exact du moteur (cityEconomyInputs) : la case de ville rapporte
      // 0 (ALIGNEMENT-CROISSANCE — socle R-66 abrogé) + tranche démographique
      // (R-60bis — 0 sous pop 7) + 1 C par citoyen intérieur Vendeur+.
      const tier = interiorCitizenFor(c.pop);
      const interior = Math.max(0, c.pop - c.workedTiles.length);
      let commerce = tier.commerce * (1 + interior);
      for (const key of c.workedTiles) {
        const y = v.state.map[key];
        if (!y) continue;
        commerce += TERRAIN_COMMERCE[y.terrain] ?? 0;
      }
      const raw = conversionGains(commerce, c.conversion, c.buildings);
      gpt += Math.round(raw.gold * cityGoldMultOf(c.wonders, allTechs) * empireMult * settledGpMultiplier(c, 'explorateur'));
    }
    return { treasury: player.treasury, gpt, next: nextEconomyMilestone(player.economyMilestonesClaimed ?? 0) };
  });

  // GP-CULTURE-EVENEMENTS · D6/D7 (décisions d'Erik du 13/09) : jalons
  // culturels = PALIERS T-27 de culture de civilisation + MERVEILLES
  // contrôlées — les GP n'y touchent JAMAIS (R-126 abrogée).
  const MILESTONES_TARGET = CULTURE.milestonesTarget;
  const myCulture = $derived.by(() => {
    const v = $view;
    const id = myEngineId(v);
    const p = id && v.state ? v.state.players[id] : null;
    const ownCities = id && v.state ? Object.values(v.state.cities).filter((c) => c.owner === id) : [];
    const wonderCount = ownCities.reduce((acc, c) => acc + c.wonders.length, 0);
    const paliers = p?.culturePaliers ?? 0;
    const milestones = p?.cultureMilestones ?? 0;
    return { milestones, wonderCount, paliers };
  });
  const milestonesDetail = $derived(
    `Jalons culturels (GP-CULTURE-EVENEMENTS · D6/D7 : chaque palier de culture de civilisation franchi compte +1, chaque merveille contrôlée compte +1 — les GP n’y comptent PLUS, R-126 abrogée) — ${myCulture.paliers} palier(s) de culture + ${myCulture.wonderCount} merveille(s) contrôlée(s) — ${MILESTONES_TARGET} requis pour les Nations Unies (R-116/R-131)`,
  );
  const myResearch = $derived.by(() => {
    const v = $view;
    const id = myEngineId(v);
    const p = id && v.state ? v.state.players[id] : null;
    if (!p) return { tech: null as string | null, progress: 0, cost: 0, stored: 0 };
    const tech = p.researching ? TECHS[p.researching] ?? null : null;
    return {
      tech: p.researching,
      progress: p.researching ? p.scienceProgress[p.researching] ?? 0 : 0,
      cost: tech?.cost ?? 0,
      stored: p.scienceStored ?? 0,
    };
  });
  const myResearchRatio = $derived(myResearch.cost > 0 ? Math.min(1, myResearch.progress / myResearch.cost) : 0);

  // FIN-DE-TOUR-PRODUCTION (18/09) : blocages de fin de tour — le bouton
  // « Fin de tour » est désactivé avec la liste des blocages (libellés
  // pédagogiques partagés avec le rejet serveur). Phase « orders » uniquement.
  const myBlocages = $derived.by(() => {
    const v = $view;
    const id = myEngineId(v);
    if (!v.state || !id || v.phase !== 'orders' || v.status !== 'active' || v.locked) return [];
    return blocagesFinDeTour(v.state, id, v.orders);
  });
  const myBlocagesLabel = $derived(myBlocages.map((b) => libelleBlocageFinDeTour($view.state!, b)).join('\n'));
  const myName = $derived.by(() => {
    const v = $view;
    return v.players.find((p) => p.id === v.playerId)?.name ?? '';
  });

  // UI-JEU-T1 · D4 : portrait de dirigeant (civ du joueur) — portrait dessiné
  // si disponible, sinon logo or de la nation (jamais de trou).
  const myPortrait = $derived(portraitDirigeant(myCivId));
  // UI-JEU-T1 · D5 : compteur d'unités en attente d'ordres (badge du bouton
  // circulaire — même prédicat que le menu « unités sans ordre », R-81).
  const attenteOrdres = $derived.by(() => {
    const v = $view;
    if (!v.state || v.phase !== 'orders' || v.locked || v.status !== 'active') return 0;
    return unitsWithoutOrders(v).length;
  });

  // 7h · R-124 : composants du Vaisseau spatial contrôlés par le joueur
  // (dérivés des bâtiments des villes — source unique moteur).
  const SHIP_COMPONENTS = $derived.by(() => {
    const engine = myEngineId($view);
    const built = new Set<string>(
      engine && $view.state
        ? Object.values($view.state.cities)
            .filter((c) => c.owner === engine)
            .flatMap((c) => c.buildings)
        : [],
    );
    const defs: Array<[string, string]> = [
      ['vaisseau_habitation', 'Habitation (400)'],
      ['vaisseau_support_vie', 'Support de vie (120)'],
      ['vaisseau_carburant', 'Carburant (80)'],
      ['vaisseau_propulsion', 'Propulsion (200)'],
    ];
    return defs.map(([cid, name]) => ({ id: cid, name, built: built.has(cid) }));
  });

  const victoryEvent = $derived.by(() => {
    const v = $view;
    for (let i = v.events.length - 1; i >= 0; i--) {
      const e = v.events[i]!;
      if (e.type === 'Victory') return e as GameEvent & { type: 'Victory' };
    }
    return null;
  });
  const showVictory = $derived(!!$view.state?.winner);

  // Toasts d'erreur réseau (déjà déclarés en tête : pushErrorToast).
  const unsubError = error.subscribe((e) => {
    if (!e) return;
    pushErrorToast(e);
    error.set(null);
  });

  onDestroy(() => {
    unsubReplay();
    unsubError();
  });
</script>

<!-- UI-JEU-T1 · D1 : Ctrl+Alt+D bascule le calque de développement. -->
<svelte:window
  onkeydown={(e) => {
    raccourciCalqueDev(e);
    // MENU-VILLE-QUEUE · D3 : Échap ferme le panneau de ville (comme la
    // vue ville avant elle). Les autres overlays gardent leurs propres
    // fermetures (relecture, dialogues).
    if (e.key === 'Escape' && get(ui).selectedCityId !== null) selectNothing(ui);
    // ORDRES-UNITES · D6 (décisions d'Erik du 06/10) : raccourcis d'ordre
    // sur l'unité sélectionnée — F Fortifier · H Soigner · S Vigilance ·
    // Z/Espace Passer · B Fonder. UN SEUL gestionnaire central, avec
    // gardes : jamais pendant une saisie texte (chat futur), sous une
    // modale ouverte (régimes, victoire, relecture), en vue ville, hors
    // tour éditable, ou sans unité à soi sélectionnée.
    raccourciOrdreUnite(e);
    // FLUIDITE-SELECTION (Erik 05/11, D-C) : N = prochaine unité disponible,
    // caméra glissante (les raccourcis F/H/S/Z/Espace/B restent INTACTS).
    raccourciCyclage(e);
    // GOD-MODE (Erik 22/10, D3) : Ctrl+J puis W — bascule de la révélation
    // complète (solo/bots uniquement, confirmée par le serveur).
    raccourciGodMode(e);
  }}
/>

<main class="game">
  <header class="bar">
    <!-- Barre supérieure AAA (D3) : chips de ressources à gauche, tour +
         civ/ère au centre, joueur + engrenage à droite. -->
    <div class="bar-zone bar-gauche">
      {#if $view.state}
        <span class="res" title="Trésorerie d'empire (R-134) — zéro entretien ; + GPT net des villes focus Or (R-90)">
          <img src="/art/icone_or.png" alt="Or" onerror={hideImg} />
          {myEconomy.treasury.toLocaleString('fr-FR')}
          <span class="gpt" class:negative={myEconomy.gpt < 0}>(+{myEconomy.gpt}/tour)</span>
        </span>
        {#if myEconomy.next}
          <span
            class="res milestone"
            title="Prochain palier économique (R-136) — {myEconomy.next.label}"
          >
            Palier {myEconomy.next.threshold.toLocaleString('fr-FR')} or : {Math.min(100, Math.round((myEconomy.treasury / myEconomy.next.threshold) * 100))}%
          </span>
        {/if}
        <span class="res" title={milestonesDetail}>
          <img src="/art/icone_culture.png" alt="Jalons culturels" onerror={hideImg} />
          {myCulture.milestones}/{MILESTONES_TARGET}
        </span>
        <button type="button" class="research" title="Choix technologique (R-85)" onclick={() => (showResearch = !showResearch)}>
          <img src="/art/icone_science.png" alt="Science" onerror={hideImg} />
          {#if myResearch.tech}
            {TECHS[myResearch.tech]?.name ?? myResearch.tech}
            <span class="minibar"><span class="minifill" style:width={`${myResearchRatio * 100}%`}></span></span>
            {myResearch.progress}/{myResearch.cost}
          {:else if myResearch.stored > 0}
            <em class="reserve">Choisir… ({myResearch.stored} en attente)</em>
          {:else}
            Recherche
          {/if}
        </button>
        <button type="button" class="gov" class:anarchy={myInAnarchy} title="Gouvernement (R-121/R-122)" onclick={() => (showGovernment = !showGovernment)}>
          <img src="/art/icone_gouvernement.png" alt="Gouvernement" onerror={hideImg} />
          {GOVERNMENTS[myGovernment]?.name ?? myGovernment}
        </button>
      {/if}
    </div>
    <div class="bar-zone bar-centre">
      {#if !vueVilleActive && $view.state}
        <span class="tour-chip" title="Tour courant">Tour <strong>{$view.turn}</strong></span>
        <button
          type="button"
          class="civbadge"
          title={myCivTooltip}
          onclick={() => (showGovernment = !showGovernment)}
        >
          <span class="civname">{civName(myCivId)}</span>
          <span class="eraname">
            {eraLabel(myEra)}{#if adversairesListe.length > 0} · {adversairesListe.length === 1 ? 'Adversaire' : 'Adversaires'} : {#each adversairesListe as a, i (a.id)}{#if i > 0} · {/if}<span class="couleur-joueur" style:background={a.couleur} title={a.nomPalette}></span>{a.label}{/each}{/if}
          </span>
        </button>
      {/if}
      {#if $view.godMode}
        <!-- GOD-MODE (Erik 22/10, D3) : bandeau discret tant que la révélation
             est active — or-sur-sombre, piloté par l'état serveur. -->
        <span class="godmode" title="GOD MODE — carte entièrement révélée (bouton God mode ou Ctrl+J puis G pour basculer)">GOD MODE</span>
      {/if}
      {#if vueVilleActive}<span class="chip">Vue ville — Échap ou double-clic hors de la ville pour sortir</span>{/if}
    </div>
    <div class="bar-zone bar-droite">
      {#if $view.state && myName}<span class="me" title="Votre nom de joueur">Vous jouez : <strong>{myName}</strong></span>{/if}
      <!-- UI-JEU-T1 · D1 : engrenage discret (liseré or) — miroir du
           raccourci Ctrl+Alt+D pour le calque dev. -->
      <button
        type="button"
        class="engrenage"
        class:actif={$calqueDev}
        title="Interface de développement (Ctrl+Alt+D) — diagnostics, liens et outils ; caché par défaut"
        aria-label="Basculer l'interface de développement"
        onclick={basculerCalqueDev}
      >⚙</button>
      <!-- HANDOFF-CHRONIQUES · D6 : accès au journal de débogue (Paramètres). -->
      <button
        type="button"
        class="parametres"
        title="Paramètres — journal de débogue (coordonnées)"
        aria-label="Ouvrir les paramètres"
        onclick={() => (showParametres = !showParametres)}
      >☰</button>
    </div>
    {#if $calqueDev}
      <!-- UI-JEU-T1 · L1 — CALQUE DEV (inventaire D2) : éléments de
           développement, gardent leur fonction quand affichés. -->
      <div class="bar-dev">
        <span class="dev-etiquette">DEV</span>
        <a href="#/lobby">← Lobby</a>
        <span class="chip">Partie {code}</span>
        {#if $view.state}
          <span class="chip" class:resolving={$view.phase === 'resolving'}>{$view.phase === 'resolving' ? 'Résolution…' : 'Ordres'}</span>
          <span class="net net-{$status}">{$status}</span>
          {#if $view.locked}<span class="chip locked">Verrouillé</span>{/if}
          <button type="button" onclick={() => client.resync()}>Resync</button>
          <!-- FLUIDITE-SELECTION (Erik 05/11, D-D) : le cyclage automatique
               des unités (sélection suivante + caméra glissante) est
               désactivable ici ; la touche N (cyclage manuel) reste active. -->
          <button
            type="button"
            class:active-toggle={cyclageAuto}
            title="Cyclage automatique : dès qu'une unité finit (ordre passif ou PM épuisées), la sélection bascule sur la suivante et la caméra glisse. Touche N = cyclage manuel."
            onclick={basculerCyclageAuto}
          >Cyclage auto</button>
          {#if $view.state && !autreHumainPresent($view.players, $view.playerId)}
            <!-- GODMODE-BOUTON (Erik 04/11, D1/D3) : la MÊME bascule que le
                 chord Ctrl+J→G, visible solo/bots uniquement (garde miroir du
                 refus serveur — le serveur tranche en dernier ressort). -->
            <button
              type="button"
              class:active-toggle={$view.godMode}
              title="God mode — carte entièrement révélée (solo/bots uniquement). Raccourci : Ctrl+J puis G"
              onclick={basculerGodMode}
            >God mode</button>
          {/if}
          <!-- UI-JEU-T3 · D4 : le bouton « Rendements » a migré dans le panneau
               de filtres au-dessus de la minimap (store persistant filtresCarte). -->
          {#if config.rendu3d}
            <button
              type="button"
              class:active-toggle={rendu3d}
              title="Rendu 3D du terrain (chantier V1 — le rendu 2D reste disponible : ce bouton est un flag de repli)"
              onclick={basculerRendu3d}
            >
              3D
            </button>
          {/if}
          {#if devMode}<a href={`#/debug/${code}`}>Debug</a>{/if}
          <!-- FULLSCREEN-PERF · L2 (c) : curseur « Qualité de rendu » —
               plafond du DPR effectif ('auto' = PLEIN-ECRAN-NET inchangé). -->
          <label class="qualite" title="Qualité de rendu : plafond de la résolution (DPR) en plein écran. Auto = netteté maximale (comportement actuel) ; ×1/×1,5/×2 = plus fluide, image légèrement agrandie. Choix mémorisé.">
            Qualité
            <select value={String($qualiteRendu)} onchange={(e) => changerQualiteRendu(qualiteDepuisValeur(e.currentTarget.value))}>
              {#each QUALITES as q}
                <option value={String(q)}>{q === 'auto' ? 'Auto' : `×${q}`}</option>
              {/each}
            </select>
          </label>
          <!-- FULLSCREEN-PERF · L0 : HUD perf (FPS + résolution rendue). -->
          <HudPerf />
        {/if}
      </div>
    {/if}
  </header>

  {#if $view.status === 'waiting'}
    <div class="center">
      <p class="waiting">En attente des autres joueurs…</p>
      <p>Lien d'invitation : <code>/#/join/{code}</code> — ou lancez le bot : <code>pnpm --filter @game/server bot -- {code} Bot</code></p>
    </div>
  {:else if !$view.state}
    <div class="center"><p>Chargement de l'état…</p></div>
  {:else}
    <div class="body">
      <div class="map-area" bind:this={mapArea}>
        <GameCanvas
          {client}
          {ui}
          {playback}
          {showYields}
          {hideEntities}
          montrerRessources={$filtresCarte.ressources}
          mode3d={rendu3d}
          onAction={handleAction}
          onRightClick={handleRightClick}
          onCancelDraft={cancelDraft}
          onReady={(api) => (canvasApi = api)}
          onPlaybackActive={onPlaybackActiveChange}
          // MENU-VILLE-QUEUE · D4 : (débranché) vueVilleId={$vueVille}
          //   onEnterVueVille={entrerVueVille} onExitVueVille={sortirVueVille}
          //   onVueVillePret={() => (vueVilleMontee = true)}
          // MENU-VILLE-QUEUE · D5 : rendements + zone cultivable du panneau.
          villeRendementsId={$ui.selectedCityId}
          {etatReplay}
          {replayActif}
          onExitReplay={terminerReplay}
          casesRapport={casesRapport}
          onRapport={ouvrirRapport}
        />
        {#if !vueVilleActive && propositionsArmee.length > 0}
          <!-- GESTE-ARMEE rév. 2 : proposition automatique de formation
               (≥ 3 unités même type même arrivée) — refusable, sélection
               par clic au-delà de 3. -->
          <PropositionArmee propositions={propositionsArmee} onFormer={formerArmeeProposee} onIgnorer={ignorerPropositionArmee} />
        {/if}
        {#if !vueVilleActive && $view.state}
          <!-- UI-JEU-T1 · D4 : médaillon du dirigeant (droite sous la barre,
               façon Civ VI). Portrait dessiné si la civ en a un, sinon logo
               or de la nation ; initiale or en dernier recours — jamais de
               trou. Tooltip : nom du dirigeant.
               RÉVISION CHRONIQUES (Erik 04/10) : les nations ADVERSES
               apparaissent en PASTILLES à gauche du médaillon (même rangée)
               — logo or de la nation, éliminée = grisée + barrée ; le
               survol ouvre le détail (nom/bot, civ — dirigeant, ère,
               régime). Tranchages Erik : survol SEUL, éliminés visibles. -->
          <div class="portrait-site">
            {#each adversairesDetail as a (a.id)}
              <div class="pastille" class:elimine={a.defeated} class:jev={a.jev} tabindex="0" aria-label={`${a.nom} — ${civName(a.civ)}`}>
                {#if a.jev}<span class="pastille-jev-badge" title="Jev — adversaire LLM">🤖</span>{/if}
                <span class="pastille-cadre" class:logo={!nationDe(a.civ)?.logo}>
                  {#if nationDe(a.civ)?.logo}
                    <img
                      src={nationDe(a.civ)?.logo ?? ''}
                      alt={civName(a.civ)}
                      onerror={hideImg}
                      style:width={`${3.2 * (nationDe(a.civ)?.logoEchelle ?? 1)}rem`}
                      style:height={`${3.2 * (nationDe(a.civ)?.logoEchelle ?? 1)}rem`}
                    />
                  {:else}
                    <span class="pastille-initiale">{(civName(a.civ)[0] ?? '?').toUpperCase()}</span>
                  {/if}
                </span>
                <span class="pastille-detail" role="tooltip">
                  <strong>{a.nom}{a.bot ? ` 🤖 · ${capitalise(a.difficulte)}` : ''}</strong>
                  <span>{civName(a.civ)}{civLeader(a.civ) ? ` — ${civLeader(a.civ)}` : ''}</span>
                  <span>{eraLabel(a.era)}</span>
                  <span>{GOVERNMENTS[a.government]?.name ?? a.government}</span>
                  <span class:guerre={a.enGuerre}>{a.enGuerre ? '⚔ En guerre' : '🕊 Paix'}</span>
                  {#if a.defeated}<span class="elimine-mention">Éliminé</span>{/if}
                </span>
                <!-- DIPLOMATIE-T1 · D3 : badge ⚔ en guerre ; sinon bouton
                     « Déclarer la guerre » (modale de confirmation).
                     BOT-TC (Erik 25/10, L3) : en guerre, bouton « Proposer
                     la paix » (🕊) — la réponse du bot est annoncée en
                     direct (toast) et gardée aux Chroniques. -->
                {#if a.enGuerre}
                  <span class="pastille-guerre" aria-label="En guerre">⚔</span>
                  {#if !a.defeated}
                    <button
                      type="button"
                      class="pastille-guerre declarer paix"
                      title={`Proposer la paix à ${a.nom} (publique — le bot répond selon le rapport de forces)`}
                      onclick={() => (propositionPaix = { id: a.id, nom: a.nom })}
                    >🕊</button>
                    <!-- DIPLOMATIE-T2 · D5 : bouton « Négocier » — modale de
                         négociation (paix COMPENSÉE privée + échange de
                         techs) ; la réponse du bot arrive en direct. -->
                    <button
                      type="button"
                      class="pastille-guerre declarer negocier"
                      title={`Négocier avec ${a.nom} (privé — paix compensée, échange de technologies)`}
                      onclick={() => (negociationCible = { id: a.id, nom: a.nom, enGuerre: a.enGuerre, defeated: a.defeated })}
                    >🤝</button>
                  {/if}
                {:else if !a.defeated}
                  <button
                    type="button"
                    class="pastille-guerre declarer"
                    title={`Déclarer la guerre à ${a.nom} (publique et mutuelle)`}
                    onclick={() => (declarationGuerre = { id: a.id, nom: a.nom })}
                  >⚔</button>
                  <!-- DIPLOMATIE-T2 · D5 : négocier en PAIX aussi (échange de
                       techs ; l'échange avec un ennemi est interdit). -->
                  <button
                    type="button"
                    class="pastille-guerre declarer negocier"
                    title={`Négocier avec ${a.nom} (privé — échange de technologies)`}
                    onclick={() => (negociationCible = { id: a.id, nom: a.nom, enGuerre: a.enGuerre, defeated: a.defeated })}
                  >🤝</button>
                {/if}
              </div>
            {/each}
            <span class="portrait-cadre" class:logo={!myPortrait.portrait} title={myPortrait.titre}>
              {#if myPortrait.src}
                <img
                  src={myPortrait.src}
                  alt={myPortrait.titre}
                  onerror={hideImg}
                  style:width={myPortrait.portrait ? '100%' : `${4.6 * myPortrait.echelle}rem`}
                  style:height={myPortrait.portrait ? '100%' : `${4.6 * myPortrait.echelle}rem`}
                />
              {:else}
                <span class="portrait-initiale">{(civName(myCivId)[0] ?? '?').toUpperCase()}</span>
              {/if}
            </span>
          </div>
          <!-- UI-JEU-T3 · D5 : minimap + panneau filtres bas-gauche (façon
               Civ VI) — masquée en vue ville comme la colonne (D6).
               MENU-VILLE-QUEUE (retour d'Erik) : la minimap et le panneau de
               ville occupent la même position bas-gauche — l'un OU l'autre,
               jamais les deux (la minimap s'efface quand le panneau est
               ouvert, comme la vue ville avant elle). -->
          {#if $ui.selectedCityId === null}
            <Minimap etat={$view.state} myId={$view.playerId} api={canvasApi} />
          {/if}
          <!-- UI-JEU-T1 · D5 : bouton de fin de tour circulaire (bas-droite,
               façon Civ VI). HANG-LOCAL UX (Erik 01/10 · option 1) : le
               bouton reste CLIQUABLE quand un blocage existe — le clic
               affiche le toast du motif via requestEndTurn (un bouton
               désactivé n'expliquait rien : « hang »). -->
          <div class="fin-tour-site">
            {#if attenteOrdres > 0 && myBlocages.length === 0}
              <!-- RÉVISION (Erik 04/10) : le badge est CLIQUABLE — chaque clic
                   sélectionne l'unité suivante sans ordre et centre l'écran
                   dessus SANS changer le zoom (même pipeline que le menu
                   « unités sans ordre » : sélection + centerOnHex). Ordre
                   déterministe R-81 (unitsWithoutOrders). -->
              <button
                type="button"
                class="fin-tour-attente"
                title="Sélectionner la prochaine unité en attente d'ordres (centre l'écran, zoom préservé)"
                onclick={cyclerUniteAttente}
              >Unités en attente d'ordres ({attenteOrdres})</button>
            {/if}
            {#if myBlocages.length > 0}
              <!-- BLOCAGE-NAVIGATION (retour d'Erik 04/10) : le LIBELLÉ est
                   cliquable LUI AUSSI — même ouverture du menu fautif que le
                   bouton rond (Erik a cliqué le texte, pas le sablier). -->
              <button
                type="button"
                class="fin-tour-libelle blocage-libelle"
                title={myBlocagesLabel}
                onclick={ouvrirMenuBlocage}
              >{`Fin de tour bloquée (${myBlocages.length})`}</button>
            {/if}
            <button
              type="button"
              class="primary fin-tour-rond"
              class:blocage={myBlocages.length > 0}
              class:occupe={$view.phase === 'resolving' || playbackActive}
              disabled={$view.locked || $view.phase !== 'orders' || $view.status !== 'active'}
              title={myBlocages.length > 0 ? myBlocagesLabel : 'Terminer le tour (verrouillage des ordres)'}
              onclick={myBlocages.length > 0 ? ouvrirMenuBlocage : requestEndTurn}
            >
              <img src="/art/icone_fin_tour.png" alt="" onerror={hideImg} />
            </button>
          </div>
        {/if}
        {#if rapportHex && resumeRapport && posRapport}
          <!-- RAPPORT-ENGAGEMENT (D2/D4) : popover ancré à la case, fermé par
               clic ailleurs / Échap / × ( listeners du composant). -->
          <RapportCombat
            resume={resumeRapport}
            x={posRapport.x}
            y={posRapport.y}
            infos={infosRapport}
            peutRejouer={peutRejouer}
            onRejouer={rejouerCombat}
            onFermer={() => (rapportHex = null)}
          />
        {/if}
        {#if $ui.selectedCityId && $view.state}
          <!-- MENU-VILLE-QUEUE · D3 : panneau de ville À GAUCHE au clic
               simple (la colonne de droite T2 reste telle quel — sélection
               inchangée). Fermeture : ×, Échap ou clic ailleurs (deselect
               → selectNothing → selectedCityId null). D5 : la carte affiche
               zone cultivable + rendements (villeRendementsId du canvas). -->
          <PanneauVille view={$view} {client} cityId={$ui.selectedCityId} onFermer={() => selectNothing(ui)} onNaviguer={naviguerVille} />
        {/if}
        {#if showIdleDialog}
          <div class="victory idle-dialog">
            {#if idleUnits.length > 0}
              <h2>Unités sans ordre</h2>
              <p>Ces unités n'ont aucun ordre pour ce tour :</p>
              <ul>
                {#each idleUnits as u, i (u.id)}
                  <li>
                    <strong>{u.id}</strong> — {u.label} {u.pos}
                    <button type="button" onclick={() => voirUniteSansOrdre(i)}>Voir</button>
                  </li>
                {/each}
              </ul>
              {#if idleUnits.length > 1}
                <p>
                  <button type="button" class="primary-btn" onclick={suivantUniteSansOrdre}>
                    Suivant ({idleIndex + 1} / {idleUnits.length})
                  </button>
                </p>
              {/if}
            {/if}
            {#if salvageCities.length > 0}
              <h2>Récupération de marteaux (7l · C7)</h2>
              <p>Ces villes détiennent des marteaux récupérés — choisissez un projet, la réserve financeront la production (réserve permanente, jamais dissipée) :</p>
              <ul>
                {#each salvageCities as c (c.id)}
                  <li><strong>{c.id}</strong> — {c.amount} marteaux en réserve</li>
                {/each}
              </ul>
            {/if}
            <div class="btns">
              <button type="button" class="primary-btn" onclick={confirmEndTurn}>Finir le tour quand même</button>
              <button type="button" onclick={() => (showIdleDialog = false)}>Revenir aux ordres</button>
            </div>
          </div>
        {/if}
        {#if nukePending && nukeArmed}
          <!-- 7m · R-139 : confirmation EXPLICITE du lancement (action irréversible). -->
          <div class="victory idle-dialog nuke-dialog">
            <h2>☢️ Lancer l'ICBM ?</h2>
            <p>
              Cible : <strong>({nukePending.q},{nukePending.r})</strong> —
              <strong>cette action est IRRÉVERSIBLE</strong> : un seul missile par partie (R-138),
              le rayon détruit TOUTES les unités autour de la cible (C13.4).
            </p>
            {#if nukeSdiWarning}<p class="nuke-warn">{nukeSdiWarning}</p>{/if}
            <p class="nuke-hint">
              R-140 : lancement INTERDIT sous Démocratie (refus, missile conservé) ;
              chaque détonation coûte 1 jalon culturel 🔶 — sauf sous Despotisme.
            </p>
            <div class="btns">
              <button type="button" class="primary-btn" onclick={confirmNuke}>Confirmer le lancement</button>
              <button type="button" onclick={cancelNuke}>Annuler</button>
            </div>
          </div>
        {/if}
        {#if myAngkorPending($view, myEngineId($view)) && !angkorDismissed}
          <!-- 7o · R-154 : Angkor Wat — choix de la merveille ET de la ville. -->
          <div class="victory idle-dialog angkor-dialog">
            <h2>🏛️ Angkor Wat — une Merveille gratuite !</h2>
            <p>
              L'artefact activé construit <strong>immédiatement</strong> la Merveille de votre choix
              dans une de vos villes (coût ignoré — R-154). Les Merveilles déjà bâties, obsolètes,
              ou à condition de victoire ne sont pas proposées.
            </p>
            <div class="angkor-cols">
              <div>
                <h3>Merveille</h3>
                <ul class="angkor-list">
                  {#each angkorEligibleWonders($view.state) as w (w)}
                    <li>
                      <button type="button" class:selected={angkorWonder === w} onclick={() => (angkorWonder = w)} title={WONDERS[w]?.effect ?? w}>
                        {WONDERS[w]?.name ?? w}
                      </button>
                    </li>
                  {/each}
                </ul>
              </div>
              <div>
                <h3>Ville</h3>
                <ul class="angkor-list">
                  {#each Object.values($view.state.cities).filter((c) => c.owner === myEngineId($view)).sort((a, b) => (a.capital === b.capital ? (a.id < b.id ? -1 : 1) : a.capital ? -1 : 1)) as c (c.id)}
                    <li>
                      <button type="button" class:selected={angkorCity === c.id} onclick={() => (angkorCity = c.id)}>
                        {c.id}{c.capital ? ' — capitale' : ''} ({c.q},{c.r})
                      </button>
                    </li>
                  {/each}
                </ul>
              </div>
            </div>
            <div class="btns">
              <button type="button" class="primary-btn" disabled={!angkorWonder || !angkorCity} onclick={confirmAngkor}>Construire la Merveille</button>
              <button type="button" onclick={() => (angkorDismissed = true)}>Décider plus tard</button>
            </div>
          </div>
        {/if}
        {#if busy}
          <div class="banner">
            {#if $view.phase === 'resolving'}Résolution du tour…{:else}Relecture du tour — clic sur la carte pour accélérer{/if}
          </div>
        {/if}
        {#if myInAnarchy}
          <div class="anarchy-banner">⚔️ ANARCHIE — marteaux, fioles, or et culture à zéro ce tour (R-122)</div>
        {/if}
        {#if showVictory}
          <div class="victory">
            <h1>{victoryEvent?.winner === myEngineId($view) ? 'Victoire !' : 'Défaite…'}</h1>
            <p>
              {victoryEvent
                ? `Vainqueur : ${nomJoueur(victoryEvent.winner)} — motif : ${
                    victoryEvent.reason === 'forfeit'
                      ? 'forfait'
                      : victoryEvent.reason === 'culture'
                        ? 'culturelle (Nations Unies achevées — R-116)'
                        : victoryEvent.reason === 'science'
                          ? 'scientifique (Vaisseau spatial lancé — R-124)'
                          : victoryEvent.reason === 'economique'
                            ? 'économique (Banque mondiale — 20 000 or, R-137)'
                            : victoryEvent.reason === 'razedCapital'
                              ? 'capitale rasée'
                              : 'domination (capitale capturée)'
                  }`
                : `Vainqueur : ${$view.state?.winner ?? '?'}`}
            </p>
            <a class="primary-btn" href="#/lobby">Retour au lobby</a>
          </div>
        {/if}
      </div>

      <!-- MENU-VILLE : pendant la vue ville, la colonne de droite disparaît
           ENTIÈREMENT (retour d'Erik : aucun panneau vide) — la carte prend
           toute la largeur et le panneau de ville flottant EST l'interface. -->
      {#if !vueVilleActive}
      <aside class="side">
        <!-- UI-JEU-T1 : « Vous jouez : X » a migré dans la barre AAA (D2). -->
        <UnitPanel view={$view} ui={$ui} {client} onCancelDraft={cancelDraft} onCancelOrder={handleCancelOrder} onConfirmDraft={confirmDraft} onCenterUnit={(id) => canvasApi?.centerOnUnit(id)} onSelectUnit={(id) => ui.set({ selectedUnitId: id, selectedCityId: null, draft: null })} onArmNuke={armNuke} onCancelNuke={cancelNuke} onArmArmy={armFormArmy} onCancelArmy={cancelFormArmy} onPickArmyCoequipier={handleArmyPick} />
        {#if $view.state && myEngineId($view) && SHIP_COMPONENTS.some((c) => c.built)}
          <!-- RESOLUTION-DEPLACEMENTS §4 : la section « Course à l'espace »
               n'apparaît qu'à la PREMIÈRE complétion d'un composant du
               vaisseau (data-driven : bâtiments des villes — R-124). -->
          <section class="ship" aria-label="Vaisseau spatial">
            <h3>Vaisseau spatial (victoire scientifique — R-124)</h3>
            <ul>
              {#each SHIP_COMPONENTS as comp (comp.id)}
                <li class:done={comp.built}>
                  {comp.built ? '✅' : '⬜'} {comp.name}
                </li>
              {/each}
            </ul>
            {#if SHIP_COMPONENTS.every((c) => c.built)}
              <p class="ready">4/4 composants — lancement !</p>
            {:else}
              <p class="shiphint">Construisez les 4 composants (tech Vol spatial) dans vos villes.</p>
            {/if}
          </section>
        {/if}
        <!-- HANDOFF-CHRONIQUES · L2 : la Chronique unifiée remplace
             Historique + Journal (D1). Un combat cliqué ouvre le rapport
             RAPPORT-ENGAGEMENT (D5) — recentrage (zoom préservé) puis
             popover, même mécanique que le clic case.
             CHAT-SOCLE (Erik 29/10, D1/D5) : le chat s'ajoute EN ONGLET de
             la colonne droite (la place libérée par les Chroniques) —
             canaux Général + conversations par joueur rencontré. -->
        <div class="onglets-colonne" role="tablist" aria-label="Panneaux de la colonne">
          <button
            type="button"
            role="tab"
            class:actif={ongletColonne === 'chroniques'}
            aria-selected={ongletColonne === 'chroniques'}
            onclick={() => (ongletColonne = 'chroniques')}
          >Chroniques</button>
          <button
            type="button"
            role="tab"
            class:actif={ongletColonne === 'chat'}
            aria-selected={ongletColonne === 'chat'}
            onclick={() => (ongletColonne = 'chat')}
          >💬 Messagerie</button>
        </div>
        {#if ongletColonne === 'chat'}
          <Chat
            view={$view}
            onEnvoyer={(canal, texte) => client.envoyerChat(canal as 'general' | string, texte)}
            onOfficieliser={officieliserDepuisChat}
          />
        {:else}
          <Chroniques view={$view} onCentrerHex={(hex) => canvasApi?.centerOnHex(hex)} onOuvrirCombat={ouvrirCombatChronique} />
        {/if}
        <!-- REPLAY-RESOLUTION (D4) : relecture du dernier tour résolu.
             Indisponible sans paire mémorisée (reconnexion/chargement : le
             pré-état n'existe pas localement — L2, défaut sûr).
             UI-JEU-T2 · D3 : bouton restylé (niveau du reste) — comportement
             intact (relecture, indisponibilité, info-bulle). -->
        <button
          type="button"
          class="replay-btn"
          class:active-toggle={replayActif}
          disabled={!$replayPair || playbackActive}
          title={$replayPair
            ? 'Rejouer le dernier tour résolu, depuis les positions d\u2019origine (clic = accélérer, Échap = quitter)'
            : 'Relecture indisponible : l\u2019état d\u2019avant résolution n\u2019est pas mémorisé (démarrage, reconnexion ou rechargement de la page)'}
          onclick={replayActif ? terminerReplay : demarrerReplay}
        >
          {replayActif ? '⏹ Quitter la relecture (Échap)' : '⟲ Rejouer la résolution'}
        </button>
        <!-- HANDOFF-CHRONIQUES · D6 : le Journal (débogue — coordonnées et
             centrage) a migré dans le menu Paramètres (bouton ☰ de la barre).
             RÉVISION CHRONIQUES (Erik 04/10) : le panneau « Adversaires »
             est SUPPRIMÉ de la colonne — les nations adverses deviennent des
             pastilles à gauche du médaillon (détail au survol). -->
        {#if $calqueDev}
          <!-- UI-JEU-T1 · L1 : état brut = outil de dev (D2) — caché en mode
               joueur, réaffichable via engrenage / Ctrl+Alt+D. -->
          <details class="raw">
            <summary>État brut (debug)</summary>
            <pre>{JSON.stringify($view.state, null, 2)}</pre>
          </details>
        {/if}
      </aside>
      {/if}
    </div>
  {/if}

  {#if showResearch && $view.state}
    <TechTree view={$view} {client} onClose={() => (showResearch = false)} />
  {/if}

  {#if showGovernment && $view.state}
    <GovernmentPanel view={$view} {client} onClose={() => (showGovernment = false)} />
  {/if}

  {#if showRegimesModale && $view.state}
    <RegimesModale view={$view} {client} onClose={() => (showRegimesModale = false)} />
  {/if}
  {#if $chat.popupRencontre && $view.state}
    <!-- CHAT-SOCLE (D2) : popup de première rencontre (PlayerMet EN DIRECT —
         jamais au chargement : les rencontres persistées reviennent par le
         Welcome sans popup). -->
    {@const rencontre = $view.players.find((p) => p.engineId === $chat.popupRencontre)}
    <RencontreModale
      nom={rencontre?.name ?? $chat.popupRencontre}
      nation={rencontre ? civName(rencontre.civId) : ''}
      couleur={rencontre ? (FACTIONS4[paletteDe(rencontre.engineId)]?.base ?? '#6E6E74') : '#6E6E74'}
    />
  {/if}
  {#if negociationCible && $view.state}
    <!-- DIPLOMATIE-T2 · D5 : modale de négociation (privée). -->
    <NegociationModale
      view={$view}
      {client}
      cible={negociationCible}
      sectionSuggeree={negociationSection ?? undefined}
      onClose={() => {
        negociationCible = null;
        negociationSection = null;
      }}
    />
  {/if}
  {#if declarationGuerre && $view.state}
    <!-- DIPLOMATIE-T1 · D3 : confirmation — « La guerre est publique et mutuelle » -->
    <div class="parametres-overlay" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) declarationGuerre = null; }}>
      <div class="parametres-boite guerre-boite">
        <div class="parametres-tete">
          <h2>Déclarer la guerre ?</h2>
          <button type="button" class="fermer" aria-label="Annuler" onclick={() => (declarationGuerre = null)}>×</button>
        </div>
        <p class="guerre-texte">
          Vous allez déclarer la guerre à <strong>{declarationGuerre.nom}</strong>.
        </p>
        <p class="guerre-hint">La guerre est <strong>publique et mutuelle</strong> : toutes les nations en seront informées, et vos attaques comme les siennes seront débloquées. L'espionnage et les caravanes ne sont pas concernés.</p>
        <div class="guerre-btns">
          <button type="button" class="guerre-annuler" onclick={() => (declarationGuerre = null)}>Annuler</button>
          <button type="button" class="guerre-confirmer" onclick={() => { const cible = declarationGuerre; if (!cible) return; client.declareWar(cible.id); declarationGuerre = null; }}>⚔ Déclarer la guerre</button>
        </div>
      </div>
    </div>
  {/if}

  {#if propositionPaix && $view.state}
    <!-- BOT-TC (Erik 25/10, L3) : confirmation — miroir de la déclaration ;
         la réponse du bot (deciderPaix) est annoncée en direct (toast) et
         gardée aux Chroniques. -->
    <div class="parametres-overlay" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) propositionPaix = null; }}>
      <div class="parametres-boite guerre-boite">
        <div class="parametres-tete">
          <h2>Proposer la paix ?</h2>
          <button type="button" class="fermer" aria-label="Annuler" onclick={() => (propositionPaix = null)}>×</button>
        </div>
        <p class="guerre-texte">
          Vous allez proposer la paix à <strong>{propositionPaix.nom}</strong>.
        </p>
        <p class="guerre-hint">La proposition est <strong>publique</strong> : la nation visée répond selon le rapport de forces (elle accepte si affaiblie, ou après une longue guerre) — sinon elle refuse.</p>
        <div class="guerre-btns">
          <button type="button" class="guerre-annuler" onclick={() => (propositionPaix = null)}>Annuler</button>
          <button type="button" class="guerre-confirmer paix" onclick={() => { const cible = propositionPaix; if (!cible) return; client.proposePeace(cible.id); propositionPaix = null; }}>🕊 Proposer la paix</button>
        </div>
      </div>
    </div>
  {/if}

  {#if showParametres}
    <!-- HANDOFF-CHRONIQUES · D6 : le journal de débogue (Journal.svelte,
         migré TEL QUEL — coordonnées, ligne ⚔ et centrage conservés). -->
    <div class="parametres-overlay" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) showParametres = false; }}>
      <div class="parametres-boite">
        <div class="parametres-tete">
          <h2>Paramètres</h2>
          <button type="button" class="fermer" aria-label="Fermer" onclick={() => (showParametres = false)}>×</button>
        </div>
        <p class="parametres-hint">Journal de débogue — coordonnées brutes du dernier tour (outil de développement).</p>
        <Journal view={$view} onCentrerHex={(hex) => canvasApi?.centerOnHex(hex)} combats={nbCombatsCeTour} onOuvrirCombats={ouvrirDernierCombat} />
      </div>
    </div>
  {/if}

  <div class="toasts" role="status">
    {#each $toasts as t (t.id)}
      <div class="toast {t.kind}">{t.text}</div>
    {/each}
    {#each errorToasts as t (t.id)}
      <div class="toast {t.kind}">{t.text}</div>
    {/each}
  </div>
</main>

<style>
  main.game { display: flex; flex-direction: column; height: 100vh; font-family: system-ui, sans-serif; color: #e3e8ec; background: #10151a; }
  /* UI-JEU-T1 · D3 — barre supérieure AAA (tokens LOBBY-PREMIUM :
     or-sur-sombre, serif des titres, ombres douces). */
  .bar {
    display: flex; gap: 0.9rem; align-items: center; flex-wrap: wrap;
    border-bottom: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    background: linear-gradient(180deg, #1a1610 0%, #120f0a 100%);
    padding: 0.4rem 0.9rem;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
    position: relative;
  }
  .bar-zone { display: flex; gap: 0.7rem; align-items: center; }
  .bar-gauche { flex: 1 1 auto; min-width: 0; flex-wrap: wrap; }
  .bar-centre { flex: 0 1 auto; justify-content: center; }
  .bar-droite { flex: 1 1 auto; justify-content: flex-end; min-width: 0; }
  /* Calque dev (L1) : rangée secondaire sous la barre, présentation sobre. */
  .bar-dev {
    flex-basis: 100%;
    display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap;
    border-top: 1px dashed rgba(201, 162, 39, 0.25);
    margin-top: 0.3rem; padding-top: 0.35rem;
  }
  .dev-etiquette {
    font-family: var(--serif-or, Georgia, serif); font-size: 0.62rem; letter-spacing: 0.18em;
    color: var(--or, #c9a227); border: 1px solid var(--or-sombre, #8a6d1a);
    border-radius: 3px; padding: 0.05rem 0.35rem;
  }
  /* FULLSCREEN-PERF · L2 (c) — curseur Qualité de rendu (calque dev). */
  .qualite { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.8rem; color: var(--texte-doux, #b6ad93); }
  /* GODMODE-BOUTON (Erik 04/11, D1) — état ACTIF du bouton God mode
     (miroir de l'engrenage actif ; vaut aussi pour le bouton 3D du calque). */
  .bar-dev .active-toggle {
    color: var(--or-clair, #e8c96a); background: rgba(201, 162, 39, 0.18);
    border-color: var(--or, #c9a227); box-shadow: 0 0 8px rgba(201, 162, 39, 0.35);
  }
  .qualite select {
    background: #1f2a33; color: var(--texte, #e9e4d3); border: 1px solid #3c4a55;
    border-radius: 6px; padding: 0.05rem 0.3rem; font: inherit; cursor: pointer;
  }
  /* D1 — engrenage discret (liseré or). */
  .engrenage {
    background: rgba(201, 162, 39, 0.06); border: 1px solid var(--or-sombre, #8a6d1a);
    color: var(--texte-doux, #b6ad93); border-radius: 6px; padding: 0.15rem 0.5rem;
    font-size: 0.95rem; line-height: 1.2;
  }
  .engrenage:hover { color: var(--or-clair, #e8c96a); border-color: var(--or, #c9a227); }
  .engrenage.actif { color: var(--or-clair, #e8c96a); background: rgba(201, 162, 39, 0.18); box-shadow: 0 0 8px rgba(201, 162, 39, 0.35); }
  /* HANDOFF-CHRONIQUES · D6 — bouton Paramètres (même gabarit que l'engrenage). */
  .parametres {
    background: rgba(201, 162, 39, 0.06); border: 1px solid var(--or-sombre, #8a6d1a);
    color: var(--texte-doux, #b6ad93); border-radius: 6px; padding: 0.15rem 0.5rem;
    font-size: 0.95rem; line-height: 1.2;
  }
  .parametres:hover { color: var(--or-clair, #e8c96a); border-color: var(--or, #c9a227); }
  /* D6 — modale Paramètres (journal de débogue). */
  .parametres-overlay {
    position: fixed; inset: 0; z-index: 400;
    background: rgba(0, 0, 0, 0.55);
    display: flex; align-items: center; justify-content: center;
  }
  .parametres-boite {
    width: min(680px, 92vw); max-height: 80vh; overflow: auto;
    background: linear-gradient(180deg, #241f16 0%, #1b1712 100%);
    border: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.35));
    border-radius: 12px; padding: 1rem 1.2rem;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(201, 162, 39, 0.12);
  }
  .parametres-tete { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.3rem; }
  .parametres-tete h2 {
    margin: 0;
    font-family: var(--serif-or, Georgia, serif); font-size: 1rem;
    text-transform: uppercase; letter-spacing: 0.12em; color: var(--or-clair, #e8c96a);
  }
  .parametres-boite .fermer {
    background: transparent; border: 1px solid var(--or-sombre, #8a6d1a); border-radius: 6px;
    color: var(--texte-doux, #b6ad93); font-size: 1rem; line-height: 1; padding: 0.15rem 0.5rem; cursor: pointer;
  }
  .parametres-boite .fermer:hover { color: var(--or-clair, #e8c96a); border-color: var(--or, #c9a227); }
  .parametres-hint { color: var(--texte-doux, #b6ad93); font-size: 0.8rem; margin: 0 0 0.6rem; }
  /* D3 — tour bien visible (serif or). */
  .tour-chip {
    font-family: var(--serif-or, Georgia, serif); font-size: 1rem; letter-spacing: 0.08em;
    color: var(--texte, #e9e4d3);
    border: 1px solid var(--panneau-bord, rgba(201, 162, 39, 0.55)); border-radius: 999px;
    padding: 0.15rem 0.85rem; background: rgba(13, 20, 32, 0.72);
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.45);
    white-space: nowrap;
  }
  .tour-chip strong { color: var(--or-clair, #e8c96a); font-size: 1.1rem; }
  /* GOD-MODE (Erik 22/10, D3) — bandeau discret or-sur-sombre. */
  .godmode {
    font-family: var(--serif-or, Georgia, serif); font-size: 0.78rem; font-weight: 700;
    letter-spacing: 0.22em; color: var(--or-clair, #e8c96a);
    border: 1px solid var(--or, #c9a227); border-radius: 999px;
    padding: 0.12rem 0.7rem; background: rgba(13, 20, 32, 0.85);
    box-shadow: 0 0 8px rgba(201, 162, 39, 0.35);
    white-space: nowrap;
  }
  .bar a { color: #7fb3ff; }
  .chip { padding: 0.1rem 0.55rem; border-radius: 999px; border: 1px solid #3c4a55; font-size: 0.8rem; background: #1f2a33; }
  .chip.resolving { border-color: #8d6e63; background: #332a24; }
  .chip.locked { border-color: #7a5b3c; background: #2e251c; }
  /* D2 — « Vous jouez : X » discret dans la barre. */
  .bar .me { font-size: 0.82rem; color: var(--texte-doux, #b6ad93); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 16rem; }
  .bar .me strong { color: var(--texte, #e9e4d3); }
  .research { display: inline-flex; align-items: center; gap: 0.35rem; }
  .research img { width: 16px; height: 16px; }
  .research .minibar { display: inline-block; width: 4rem; height: 7px; background: #12161a; border: 1px solid #3a4148; border-radius: 4px; overflow: hidden; }
  .research .minifill { display: block; height: 100%; background: #6fa3b8; }
  .research .reserve { color: #ffe082; font-style: normal; }
  .gov { display: inline-flex; align-items: center; gap: 0.35rem; }
  .gov img { width: 16px; height: 16px; }
  .gov.anarchy { border-color: #a35b45; background: #3a2420; }
  .anarchy-banner { position: absolute; top: 3.2rem; left: 50%; transform: translateX(-50%); background: #3a2420e6; border: 1px solid #a35b45; padding: 0.4rem 1rem; border-radius: 999px; font-size: 0.9rem; font-weight: 600; color: #ffab91; }
  .civbadge {
    display: flex; flex-direction: column; align-items: flex-start; gap: 0;
    border: 1px solid #7fc79a; border-radius: 6px; background: #1d2b21;
    color: var(--fg, #e8e8e8); padding: 0.15rem 0.5rem; cursor: pointer; font: inherit;
  }
  .civbadge .civname { font-weight: 700; font-size: 0.8rem; }
  .civbadge .eraname { font-size: 0.68rem; color: #9db8a6; }
  /* JEV-FUMEE-LOBBY (retour Erik 28/10) : pastille de couleur alignée sur
     les bannières de la carte — repérer « qui est qui » sans survol. */
  .couleur-joueur {
    display: inline-block; width: 0.55em; height: 0.55em; border-radius: 50%;
    margin: 0 0.15em -0.05em 0.25em; border: 1px solid rgba(0, 0, 0, 0.45);
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.18); vertical-align: baseline;
  }
  .net { font-size: 0.8rem; color: #8b98a5; }
  .gpt { font-size: 0.78rem; color: #a5d6a7; font-weight: 400; }
  .gpt.negative { color: #ef9a9a; }
  .milestone { font-size: 0.8rem; color: #ffd54f; font-weight: 400; }
  .res { display: inline-flex; align-items: center; gap: 0.25rem; font-weight: 600; }
  .res img { width: 18px; height: 18px; vertical-align: middle; }
  .net-open { color: #81c784; }
  .net-connecting { color: #ffd54f; }
  .net-closed { color: #e57373; }
  button { padding: 0.35rem 0.8rem; cursor: pointer; border-radius: 6px; border: 1px solid #46525c; background: #27313a; color: inherit; }
  button:disabled { opacity: 0.45; cursor: default; }
  button.primary { background: #2e5e3f; border-color: #3c7a52; }
  button.primary.blocage { background: #5c3a20; border-color: #a3703c; color: #ffcc80; }
  .body { display: flex; flex: 1; min-height: 0; }
  .map-area { position: relative; flex: 1; min-width: 0; }
  /* UI-JEU-T2 · D2/D3 — colonne de droite AAA : largeur conservée, scroll
     interne, fond chaud sombre + liseré or (même langage que la barre T1). */
  .side {
    width: 350px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.6rem;
    padding: 0.6rem;
    border-left: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    box-shadow: inset 3px 0 12px -6px rgba(0, 0, 0, 0.6);
    background: linear-gradient(180deg, #171310 0%, #100d09 100%);
    /* RÉVISION CHRONIQUES (Erik 04/10) : containment de peinture — la
       colonne se repeint proprement au scroll (artefact GPU « menus
       superposés » observé en coquille sur GTX 1060). */
    contain: paint;
  }
  /* CHAT-SOCLE (D5) — onglets de la colonne droite (Chroniques / 💬
     Messagerie), même langage que les chips des Chroniques. */
  .onglets-colonne {
    display: flex;
    gap: 0.25rem;
  }
  .onglets-colonne button {
    flex: 1;
    font-family: var(--serif-or, Georgia, serif);
    font-size: 0.78rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 0.25rem 0.3rem;
    border-radius: 999px;
    border: 1px solid rgba(201, 162, 39, 0.3);
    background: transparent;
    color: var(--texte-doux, #b6ad93);
    cursor: pointer;
  }
  .onglets-colonne button.actif {
    color: var(--or-clair, #e8c96a);
    border-color: var(--or, #c9a227);
    background: rgba(201, 162, 39, 0.12);
  }
  /* D3 — bouton « ⟲ Rejouer la résolution » au niveau du reste (comportement
     intact). */
  .side .replay-btn {
    font-family: var(--serif-or, Georgia, serif);
    font-size: 0.85rem; letter-spacing: 0.05em;
    color: var(--or-clair, #e8c96a);
    background: rgba(201, 162, 39, 0.08);
    border: 1px solid var(--or-sombre, #8a6d1a);
    border-radius: 8px;
    padding: 0.4rem 0.7rem;
  }
  .side .replay-btn:hover:enabled { border-color: var(--or-clair, #e8c96a); box-shadow: 0 0 10px rgba(201, 162, 39, 0.35); }
  .side .replay-btn.active-toggle { background: rgba(201, 162, 39, 0.22); border-color: var(--or, #c9a227); box-shadow: 0 0 12px rgba(201, 162, 39, 0.4); }
  /* RÉVISION CHRONIQUES (Erik 04/10) — le panneau « Adversaires » est
     supprimé de la colonne : les nations adverses sont des PASTILLES à
     gauche du médaillon (détail au survol, CSS .pastille ci-dessous). */
  /* D3 — section Vaisseau dans le même langage (bloc chaleureux, serif). */
  .ship {
    border: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    border-radius: 10px; padding: 0.6rem 0.8rem;
    background: linear-gradient(180deg, #241f16 0%, #1b1712 100%);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(201, 162, 39, 0.08);
  }
  .ship h3 {
    margin: 0 0 0.4rem;
    font-family: var(--serif-or, Georgia, serif);
    font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.12em;
    color: var(--or-clair, #e8c96a);
    border-bottom: 1px solid transparent;
    border-image: linear-gradient(90deg, transparent, var(--or, #c9a227), transparent) 1;
    padding-bottom: 0.3rem;
  }
  .ship ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.88rem; color: var(--texte, #e9e4d3); }
  .ship li.done { color: #a5d6a7; }
  .ship .ready { color: #a5d6a7; font-weight: 600; margin: 0.3rem 0 0; }
  .ship .shiphint { color: var(--texte-doux, #b6ad93); font-size: 0.8rem; margin: 0.3rem 0 0; }
  .banner { position: absolute; top: 0.7rem; left: 50%; transform: translateX(-50%); background: #000000cc; padding: 0.4rem 1rem; border-radius: 999px; font-size: 0.9rem; pointer-events: none; }
  .victory { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.8rem; background: #000000b8; text-align: center; }
  .victory h1 { font-size: 2.4rem; margin: 0; }
  .idle-dialog { justify-content: center; background: #000000a8; z-index: 5; }
  .idle-dialog h2 { margin: 0; }
  .idle-dialog ul { text-align: left; max-height: 40vh; overflow: auto; }
  .idle-dialog .btns { display: flex; gap: 0.6rem; }
  .idle-dialog button { padding: 0.4rem 1rem; border-radius: 6px; border: 1px solid #46525c; background: #27313a; color: inherit; cursor: pointer; }
  .nuke-dialog h2 { color: #ffb74d; }
  .angkor-dialog { max-width: 760px; }
  .angkor-cols { display: flex; gap: 1.2rem; justify-content: center; }
  .angkor-list { list-style: none; margin: 0; padding: 0; max-height: 42vh; overflow: auto; display: flex; flex-direction: column; gap: 0.25rem; }
  .angkor-list button { padding: 0.3rem 0.7rem; border-radius: 6px; border: 1px solid #46525c; background: #27313a; color: inherit; cursor: pointer; width: 100%; text-align: left; }
  .angkor-list button.selected { border-color: #d9a93f; background: #3a3222; color: #ffd479; }
  .nuke-warn { color: #ef9a9a; font-weight: 600; max-width: 34rem; }
  .nuke-hint { color: #8b98a5; font-size: 0.82rem; max-width: 34rem; }
  .primary-btn { background: #2e5e3f; border: 1px solid #3c7a52; padding: 0.5rem 1.2rem; border-radius: 6px; color: inherit; text-decoration: none; }
  .center { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.4rem; text-align: center; }
  .waiting { font-size: 1.2rem; }
  .toasts { position: fixed; right: 1rem; top: 3.2rem; display: flex; flex-direction: column; gap: 0.4rem; z-index: 10; max-width: 22rem; }
  .toast { padding: 0.45rem 0.8rem; border-radius: 6px; font-size: 0.88rem; box-shadow: 0 2px 8px #00000080; }
  .toast.info { background: #24404f; }
  .toast.good { background: #2c4a33; }
  .toast.bad { background: #54262a; }
  .raw summary { cursor: pointer; color: #8b98a5; font-size: 0.82rem; }
  .raw pre { max-height: 18rem; overflow: auto; font-size: 0.68rem; color: #93a1ad; }

  /* ------------------------------------------------------------------
     UI-JEU-T1 · D4 — médaillon du dirigeant (droite, sous la barre).
     RÉVISION CHRONIQUES (Erik 04/10) : le site porte AUSSI les pastilles
     des nations adverses (à gauche du médaillon, même rangée).
     ------------------------------------------------------------------ */
  .portrait-site {
    position: absolute; top: 0.7rem; right: 0.8rem; z-index: 30;
    pointer-events: auto;
    display: flex; align-items: center; gap: 0.5rem;
  }
  /* Pastille d'une nation adverse : rond or ~3,2rem (≈ 60 % du médaillon),
     logo de la nation ; éliminée = grisée + barrée (tranchage Erik). */
  .pastille { position: relative; display: flex; }
  /* JEV-FUMEE-LOBBY (retour Erik 28/10) : badge 🤖 en coin de pastille —
     l'adversaire LLM repérable d'un coup d'œil, sans survol. */
  .pastille-jev-badge {
    position: absolute; z-index: 2; top: -0.35rem; right: -0.35rem;
    font-size: 0.95rem; line-height: 1;
    background: rgba(13, 20, 32, 0.92); border: 1px solid var(--or, #c9a227);
    border-radius: 50%; padding: 0.18rem 0.2rem;
    filter: drop-shadow(0 0 4px rgba(201, 162, 39, 0.55));
    pointer-events: none;
  }
  .pastille-cadre {
    display: flex; align-items: center; justify-content: center;
    width: 3.4rem; height: 3.4rem; overflow: hidden;
    border-radius: 50%;
    border: 2px solid var(--or, #c9a227);
    box-shadow: 0 0 0 2px rgba(13, 20, 32, 0.85), 0 3px 10px rgba(0, 0, 0, 0.55);
    background: radial-gradient(circle at 50% 32%, #2a2317 0%, #14110b 100%);
  }
  .pastille-cadre img { object-fit: cover; }
  .pastille-cadre.logo img { object-fit: contain; padding: 0.3rem; filter: drop-shadow(0 0 4px rgba(201, 162, 39, 0.5)); }
  .pastille-initiale {
    font-family: var(--serif-or, Georgia, serif); font-size: 1.4rem;
    color: var(--or-clair, #e8c96a);
  }
  .pastille.elimine .pastille-cadre { filter: grayscale(1) brightness(0.75); opacity: 0.7; }
  .pastille.elimine .pastille-cadre::after {
    content: ''; position: absolute; inset: -2px; border-radius: 50%;
    background: linear-gradient(45deg, transparent 44%, #8a3a30 44%, #8a3a30 56%, transparent 56%);
  }
  /* Détail au survol (survol SEUL — tranchage Erik) : panneau AAA sous la
     pastille, aligné à droite ; visible aussi au focus clavier. */
  .pastille-detail {
    display: none;
    position: absolute; top: calc(100% + 0.5rem); right: 0;
    width: max-content; max-width: 15rem;
    flex-direction: column; gap: 0.12rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.35));
    border-radius: 10px;
    background: linear-gradient(180deg, #241f16 0%, #1b1712 100%);
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(201, 162, 39, 0.12);
    z-index: 40;
    pointer-events: none; /* le survol traverse — le panneau ne « colle » pas */
    font-size: 0.82rem; color: var(--texte, #e9e4d3);
  }
  .pastille-detail strong { font-family: var(--serif-or, Georgia, serif); color: var(--or-clair, #e8c96a); letter-spacing: 0.04em; }
  .pastille:hover .pastille-detail, .pastille:focus-within .pastille-detail { display: flex; }
  .pastille.elimine .pastille-detail .elimine-mention { color: #ef9a9a; font-weight: 600; }
  /* DIPLOMATIE-T1 · D3 — badge ⚔ / bouton « Déclarer la guerre » sur la
     pastille de nation (coin bas-droite du cadre) ; ligne d'état dans le
     détail au survol (⚔ En guerre / 🕊 Paix). */
  .pastille-guerre {
    position: absolute; bottom: -0.35rem; right: -0.35rem;
    display: flex; align-items: center; justify-content: center;
    width: 1.3rem; height: 1.3rem; border-radius: 50%;
    font-size: 0.85rem; line-height: 1;
    background: #3a1512; color: #ff8a80; border: 1px solid #a35b45;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
  }
  button.pastille-guerre.declarer { cursor: pointer; background: #24312f; color: #b6d8c2; border-color: #465c4c; opacity: 0.85; }
  button.pastille-guerre.declarer:hover { background: #2a4232; color: #a5ffb0; border-color: #5a9a6a; opacity: 1; }
  /* BOT-TC (Erik 25/10, L3) : bouton paix — décalé à GAUCHE du badge ⚔
     (les deux cohabitent en guerre au coin bas-droit de la pastille). */
  button.pastille-guerre.declarer.paix { right: 1.15rem; }
  .pastille-detail .guerre { color: #ef9a9a; font-weight: 600; }
  /* Modale de confirmation — même gabarit que Paramètres. */
  .guerre-boite { width: min(440px, 90vw); }
  .guerre-boite h2 { color: #ef9a9a; }
  .guerre-texte { margin: 0.2rem 0 0.4rem; color: var(--texte, #e9e4d3); }
  .guerre-texte strong { color: #ffab91; }
  .guerre-hint { color: var(--texte-doux, #b6ad93); font-size: 0.85rem; margin: 0 0 0.9rem; }
  .guerre-btns { display: flex; justify-content: flex-end; gap: 0.6rem; }
  .guerre-annuler, .guerre-confirmer { padding: 0.45rem 1rem; border-radius: 6px; cursor: pointer; font-size: 0.9rem; }
  .guerre-annuler { background: #27313a; border: 1px solid #46525c; color: inherit; }
  .guerre-confirmer { background: #54262a; border: 1px solid #a35b45; color: #ffcc80; font-weight: 600; }
  .guerre-confirmer:hover { background: #6b2f2f; }
  /* BOT-TC : bouton de confirmation « Proposer la paix » — palette verte. */
  .guerre-confirmer.paix { background: #22352a; border-color: #4c7a58; color: #b9f6ca; }
  .guerre-confirmer.paix:hover { background: #2d4a37; }
  .pastille-cadre { position: relative; }
  .portrait-cadre {
    display: flex; align-items: center; justify-content: center;
    width: 5.6rem; height: 5.6rem; overflow: hidden;
    border-radius: 50%;
    border: 2px solid var(--or, #c9a227);
    box-shadow: 0 0 0 2px rgba(13, 20, 32, 0.85), 0 4px 16px rgba(0, 0, 0, 0.6), 0 0 14px rgba(201, 162, 39, 0.25);
    background: radial-gradient(circle at 50% 32%, #2a2317 0%, #14110b 100%);
  }
  .portrait-cadre img { object-fit: cover; }
  .portrait-cadre.logo img { object-fit: contain; padding: 0.5rem; filter: drop-shadow(0 0 4px rgba(201, 162, 39, 0.5)); }
  .portrait-initiale {
    font-family: var(--serif-or, Georgia, serif); font-size: 2.4rem;
    color: var(--or-clair, #e8c96a);
  }

  /* ------------------------------------------------------------------
     UI-JEU-T1 · D5 — bouton de fin de tour circulaire (bas-droite,
     façon Civ VI) + badge d'attente + libellé de blocage.
     ------------------------------------------------------------------ */
  .fin-tour-site {
    position: absolute; bottom: 1.1rem; right: 1.2rem; z-index: 30;
    display: flex; flex-direction: column; align-items: center; gap: 0.45rem;
  }
  .fin-tour-attente, .fin-tour-libelle {
    font-family: var(--serif-or, Georgia, serif); font-size: 0.8rem; letter-spacing: 0.05em;
    color: var(--texte, #e9e4d3);
    background: rgba(13, 20, 32, 0.88); border: 1px solid var(--panneau-bord-doux, rgba(201, 162, 39, 0.25));
    border-radius: 999px; padding: 0.18rem 0.7rem;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
    white-space: nowrap;
  }
  .fin-tour-libelle.blocage-libelle { color: #ffcc80; border-color: #a3703c; }
  /* BLOCAGE-NAVIGATION (retour d'Erik 04/10) : le libellé de blocage est un
     BOUTON — même ouverture du menu fautif que le bouton rond. */
  button.blocage-libelle { cursor: pointer; }
  button.blocage-libelle:hover { color: #ffe0b2; border-color: var(--or, #c9a227); box-shadow: 0 2px 10px rgba(201, 162, 39, 0.35); }
  /* RÉVISION (Erik 04/10) : le badge d'attente est un BOUTON — chaque clic
     sélectionne + centre la prochaine unité sans ordre (zoom préservé). */
  button.fin-tour-attente { cursor: pointer; }
  button.fin-tour-attente:hover { color: var(--or-clair, #e8c96a); border-color: var(--or, #c9a227); box-shadow: 0 2px 10px rgba(201, 162, 39, 0.35); }
  button.fin-tour-rond {
    width: 5.4rem; height: 5.4rem; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    padding: 0;
    background: radial-gradient(circle at 50% 34%, #4a3c17 0%, #2a2310 62%, #1c170a 100%);
    border: 2px solid var(--or, #c9a227);
    box-shadow: 0 0 0 2px rgba(13, 20, 32, 0.85), 0 6px 18px rgba(0, 0, 0, 0.65), 0 0 16px rgba(201, 162, 39, 0.3);
    transition: transform 120ms ease-out, box-shadow 120ms ease-out;
  }
  button.fin-tour-rond img { width: 58%; height: 58%; object-fit: contain; filter: drop-shadow(0 0 5px rgba(232, 201, 106, 0.55)); }
  button.fin-tour-rond:hover:enabled { transform: scale(1.05); box-shadow: 0 0 0 2px rgba(13, 20, 32, 0.85), 0 8px 22px rgba(0, 0, 0, 0.7), 0 0 26px rgba(201, 162, 39, 0.5); }
  button.fin-tour-rond.blocage {
    background: radial-gradient(circle at 50% 34%, #5c3a20 0%, #3a2712 62%, #241806 100%);
    border-color: #a3703c;
    box-shadow: 0 0 0 2px rgba(13, 20, 32, 0.85), 0 6px 18px rgba(0, 0, 0, 0.65), 0 0 16px rgba(163, 112, 60, 0.45);
  }
  button.fin-tour-rond.blocage img { filter: drop-shadow(0 0 5px rgba(255, 204, 128, 0.55)); }
  button.fin-tour-rond.occupe:disabled { animation: fin-tour-pulse 1.1s ease-in-out infinite; }
  button.fin-tour-rond:disabled { opacity: 0.6; }
  @keyframes fin-tour-pulse {
    0%, 100% { box-shadow: 0 0 0 2px rgba(13, 20, 32, 0.85), 0 6px 18px rgba(0, 0, 0, 0.65), 0 0 10px rgba(201, 162, 39, 0.2); }
    50% { box-shadow: 0 0 0 2px rgba(13, 20, 32, 0.85), 0 6px 18px rgba(0, 0, 0, 0.65), 0 0 28px rgba(201, 162, 39, 0.55); }
  }

  /* D7 — responsive minimal (cible 1920×1080 ; dégradation sans casse). */
  @media (max-width: 1500px) {
    .bar-zone { gap: 0.45rem; }
    .bar .res { font-size: 0.88rem; }
    .bar .res img { width: 15px; height: 15px; }
    .tour-chip { font-size: 0.88rem; padding: 0.1rem 0.6rem; }
    .civbadge .eraname { display: none; }
    .bar .me { display: none; }
    .portrait-cadre { width: 4.4rem; height: 4.4rem; }
    .portrait-cadre.logo img { width: 3.6rem !important; height: 3.6rem !important; }
    button.fin-tour-rond { width: 4.4rem; height: 4.4rem; }
  }
</style>
