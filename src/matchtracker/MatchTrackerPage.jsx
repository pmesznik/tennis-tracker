// Tennis Tracker v0.2.0 — ekran śledzenia meczu na żywo.
import { useState, useEffect } from "react";
import { useThemeCtx } from "../theme.js";
import { useLang } from "../i18n.js";
import { getProfile, shouldSwapSides } from "./profile.js";
import { TopBar, FullScreen, BigButton, Chip, TennisBall, ClockChip, ShareIcon, Icon, useViewportH } from "./ui.jsx";
import ScoreBoard from "./scoreboard.jsx";
import * as storage from "./storage.js";
import { isChangeover } from "./gameFlow.js";
import { computeScore, formatSetsString, buildSetRow, teamLabel, otherTeam, currentServerPlayerName, TEAM1, TEAM2 } from "./scoringEngine.js";
import { shareMatch, buildLiveShareUrl } from "./shareLink.js";
import { publishLiveScore } from "./liveSync.js";
import { getStoredPalette } from "../theme.js";
import { MoreButton, MatchOptionsModal, EditNamesModal, EndMatchModal, FinalSetModal } from "./TrackerModals.jsx";
import { earlySetsRow } from "./earlyEnd.js";
import { buildLiveExtras } from "./liveExtras.js";
import { buildRenamePatch, buildSwapServerPatch } from "./matchEdit.js";

const INITIAL_STAGE = { name: "serve1", rallyCount: 0, shotType: "forehand", atNet: false, serveUsed: "1st" };

// Migawka wyniku wysyłana do Firebase, gdy mecz jest udostępniony na żywo —
// widz na stronie share-site widzi dokładnie te pola.
function buildLivePayload(match, score, secondServe = false) {
  return {
    ...(secondServe ? { s2: 1 } : {}), // po błędzie pierwszego serwisu: widz widzi „2. SERWIS”
    t1: (match.team1?.names || []).filter(Boolean),
    t2: (match.team2?.names || []).filter(Boolean),
    sets: match.endReason ? earlySetsRow(match) : buildSetRow(match.rules, score),
    gameA: score.game?.a ?? null,
    gameB: score.game?.b ?? null,
    ...(match.isDoubles && currentServerPlayerName(match, score) ? { sn: currentServerPlayerName(match, score) } : {}), // debel: serwujący zawodnik (komentator)
    server: match.initialServer ? (score.pointServer ?? score.server) : null, // przed wyborem serwującego nikt jeszcze nie serwuje
    matchWinner: match.resultWinner || score.matchWinner,
    paused: match.pausedAt != null, // pauza (przerwa): widz widzi plakietkę zamiast NA ŻYWO
    sf: match.surface || null,
    d: match.date || null,
    pal: getStoredPalette() || "classic",
    ...buildLiveExtras(match, score), // widok obserwatora v2: zegary, wykresy, statystyki
  };
}

export default function MatchTrackerPage({ matchId, onBack, onFinished, onSurfaceChange }) {
  const { t, scoreStyle } = useThemeCtx();
  const { t: tr } = useLang();
  const vh = useViewportH();
  const narrow = window.innerWidth < 460; // wąski telefon: przyciski w rzędzie tylko jako ikony
  const compact = vh < 700; // niski ekran: zagęszczamy nagłówek, żeby przyciski punktów się mieściły
  const [match, setMatch] = useState(() => storage.getMatch(matchId));
  const [stage, setStage] = useState(INITIAL_STAGE);
  const [now, setNow] = useState(() => Date.now());
  const [editingNames, setEditingNames] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [endingMatch, setEndingMatch] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  // Cała apka przebarwia się na nawierzchnię tego meczu, dopóki go oglądamy.
  useEffect(() => {
    onSurfaceChange?.(match?.surface || null);
  }, [match?.surface]);

  // Tyka co sekundę, żeby zegar meczu/seta/punktu liczył się na żywo — sam
  // czas jest zawsze wyliczany na bieżąco (Date.now() - znacznik), `now` tylko
  // wymusza ponowne renderowanie.
  useEffect(() => {
    if (match?.status !== "in_progress") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [match?.status]);

  // Ekran nie gaśnie w trakcie meczu. System zdejmuje blokadę po ukryciu aplikacji, więc po powrocie prosimy o nią znowu.
  useEffect(() => {
    if (match?.status !== "in_progress") return;
    let lock = null, off = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const l = await navigator.wakeLock?.request("screen");
        if (off) l?.release(); else lock = l;
      } catch { /* np. oszczędzanie baterii */ }
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { off = true; document.removeEventListener("visibilitychange", ask); lock?.release(); };
  }, [match?.status]);

  if (!match) {
    return (
      <FullScreen>
        <TopBar title={tr("common.matchNotFound")} onBack={onBack} />
      </FullScreen>
    );
  }

  const rules = match.rules;
  // Pauza (przerwa po secie, zmiana stron): zegary stoją, a czas pauzy nie
  // wchodzi do czasu meczu, setów ani punktów. Wszystkie znaczniki czasu są w
  // czasie "bez przerw" (Date.now() minus suma pauz), więc time.js i
  // scoringEngine liczą poprawnie bez zmian.
  const pausedMs = match.pausedMs || 0;
  const paused = match.pausedAt != null;
  const activeNow = (paused ? match.pausedAt : now) - pausedMs;
  const applyPause = (patch) => {
    const updated = storage.updateMatch(match.id, patch);
    setMatch(updated);
    // Widz udostępnionego meczu od razu widzi pauzę albo wznowienie.
    if (updated.liveShareEnabled && updated.initialServer) {
      publishLiveScore(updated.id, buildLivePayload(updated, computeScore(updated.rules, updated.pointLog, updated.initialServer || TEAM1, updated.startedAt)));
    }
  };
  // Mecz (i licznik całkowitego czasu) rusza dopiero po kliknięciu play.
  const handleStart = () => applyPause({ startedAt: Date.now() });
  const handlePause = () => applyPause({ pausedAt: Date.now() });
  const handleResume = () => applyPause({ pausedMs: pausedMs + (Date.now() - match.pausedAt), pausedAt: null });
  const score = computeScore(rules, match.pointLog, match.initialServer || TEAM1, match.startedAt);
  const name1 = teamLabel(TEAM1, match.team1.names, match.team2.names, tr("common.player1"), tr("common.player2"));
  const name2 = teamLabel(TEAM2, match.team1.names, match.team2.names, tr("common.player1"), tr("common.player2"));

  const persist = (newLog, extraPatch = {}) => {
    const newScore = computeScore(rules, newLog, match.initialServer || TEAM1, match.startedAt);
    const patch = {
      pointLog: newLog,
      status: newScore.matchWinner ? "completed" : "in_progress",
      // Cofnij może "odkończyć" mecz — wtedy endedAt wraca na null.
      endedAt: newScore.matchWinner ? (match.endedAt || Date.now() - (match.pausedMs || 0)) : null,
      ...extraPatch,
    };
    const updated = storage.updateMatch(match.id, patch);
    setSaveFailed(storage.lastSaveFailed());
    setMatch(updated);
    setStage(INITIAL_STAGE);
    if (updated.liveShareEnabled) publishLiveScore(updated.id, buildLivePayload(updated, newScore));
    if (newScore.matchWinner) onFinished(updated);
  };

  const otherPlayerInTeam = (team, name) => {
    const names = (team === TEAM1 ? match.team1.names : match.team2.names) || [];
    return names.find((n) => n !== name) || names[0];
  };

  // Single: zapisuje initialServer, jak dotychczas. Debel: dodatkowo od razu
  // ustala kolejność serwisu TYLKO drużyny, która zaczyna mecz — kolejność
  // serwisu drugiej drużyny w prawdziwym tenisie ogłasza się dopiero na
  // początku jej pierwszego gemu serwisowego (patrz handlePickOtherTeamServer
  // niżej), nie wcześniej.
  const handleSelectServer = (team, playerName) => {
    const patch = { initialServer: team };
    if (match.isDoubles) {
      patch.serverOrder = { [team]: [playerName, otherPlayerInTeam(team, playerName)] };
    }
    const updated = storage.updateMatch(match.id, patch);
    setMatch(updated);
    // Widz słyszy od razu, kto zaczyna serwisem (komentator: "Mecz rozpoczyna ...").
    if (updated.liveShareEnabled) publishLiveScore(updated.id, buildLivePayload(updated, computeScore(rules, updated.pointLog, updated.initialServer, updated.startedAt)));
  };

  // Ustala kolejność serwisu drużyny, która właśnie zaczyna swój pierwszy w
  // meczu gem serwisowy (wywoływane z bramki tuż przed Header/body niżej).
  const handlePickOtherTeamServer = (team, playerName) => {
    const serverOrder = { ...(match.serverOrder || {}), [team]: [playerName, otherPlayerInTeam(team, playerName)] };
    const updated = storage.updateMatch(match.id, { serverOrder });
    setMatch(updated);
  };

  // Debel: przed każdym kolejnym setem para wskazuje, kto serwuje pierwszy w jej
  // pierwszym gemie serwisowym tego seta (kolejność wolno zmienić między setami).
  const handlePickSetServer = (setIdx, team, playerName) => {
    const prev = match.serverOrderBySet || {};
    const serverOrderBySet = { ...prev, [setIdx]: { ...(prev[setIdx] || {}), [team]: [playerName, otherPlayerInTeam(team, playerName)] } };
    const updated = storage.updateMatch(match.id, { serverOrderBySet });
    setMatch(updated);
  };

  const handleShareLive = () => {
    let m = match;
    if (!m.liveShareEnabled) {
      m = storage.updateMatch(m.id, { liveShareEnabled: true });
      setMatch(m);
    }
    publishLiveScore(m.id, buildLivePayload(m, computeScore(rules, m.pointLog, m.initialServer || TEAM1, m.startedAt)));
    shareMatch(`${name1} – ${name2}`, buildLiveShareUrl(m.id));
  };

  const liveShareButton = (
    <button onClick={handleShareLive} title={tr("tracker.shareLiveTitle")} aria-label={tr("tracker.shareLiveTitle")} style={{
      background: match.liveShareEnabled ? `${t.danger}26` : t.tonal,
      border: "none",
      color: match.liveShareEnabled ? "#ff8a8a" : t.text,
      borderRadius: 999, padding: "0 14px", minHeight: 40, fontSize: 13, fontWeight: 650,
      cursor: "pointer", fontFamily: "inherit", flexShrink: 0, whiteSpace: "nowrap",
      display: "flex", alignItems: "center", gap: 5,
    }}>
      {match.liveShareEnabled ? <>🔴{!narrow && <> {tr("tracker.liveButton")}</>}</> : <><ShareIcon />{!narrow && <> {tr("tracker.shareLiveButton")}</>}</>}
    </button>
  );

  const commitPoint = (winner, extra = {}) => {
    const point = { winner, server: score.pointServer ?? score.server, t: Date.now() - pausedMs, ...extra };
    const log = [...match.pointLog, point];
    // Zmiana stron i koniec seta (przerwa między setami): pauza włącza się sama (czas całkowity płynie dalej).
    const next = computeScore(rules, log, match.initialServer || TEAM1, match.startedAt);
    const brk = isChangeover(next, true) || (next.sets.length > score.sets.length && !next.matchWinner);
    navigator.vibrate?.(next.completedGames > score.completedGames ? [40, 60, 40] : 25); // potwierdzenie bez patrzenia: punkt krótko, gem podwójnie
    persist(log, brk ? { pausedAt: Date.now() } : {});
  };

  const handleUndo = () => {
    // Po pomyłkowym „Błąd serwisu” / „Piłka w grze” cofamy tylko etap, nie poprzedni punkt.
    if (stage.name !== "serve1") {
      setStage(INITIAL_STAGE);
      if (match.liveShareEnabled && match.initialServer) publishLiveScore(match.id, buildLivePayload(match, score));
      return;
    }
    if (match.pointLog.length === 0) return;
    const newLog = match.pointLog.slice(0, -1);
    // Cofnięcie do środka drugiego seta unieważnia wybór decydującego seta.
    const back = computeScore(rules, newLog, match.initialServer || TEAM1, match.startedAt);
    const extra = match.finalSetChosen && back.sets.length < 2 ? { finalSetChosen: false } : {};
    // Automatyczna pauza zmiany stron włączyła się razem z cofanym punktem: zdejmujemy ją.
    const lastT = match.pointLog[match.pointLog.length - 1].t;
    if (paused && lastT != null && match.pausedAt - pausedMs - lastT < 2000) {
      extra.pausedMs = pausedMs + (Date.now() - match.pausedAt);
      extra.pausedAt = null;
    }
    persist(newLog, extra);
  };

  // Poprawa imion i nazwisk w trakcie meczu. Nazwisko trafia w zapisie znanym
  // z historii (kolejność "imię nazwisko" nie ma znaczenia), a kolejność
  // serwisu w deblu przenosimy na nowe nazwiska (po pozycji).
  const handleSaveNames = (n1, n2) => {
    const patch = buildRenamePatch(match, n1, n2, storage.listMatches().filter((m) => m.id !== match.id), tr("common.player1"), tr("common.player2"));
    const updated = storage.updateMatch(match.id, patch);
    setMatch(updated);
    setEditingNames(false);
    if (updated.liveShareEnabled && updated.initialServer) {
      publishLiveScore(updated.id, buildLivePayload(updated, computeScore(updated.rules, updated.pointLog, updated.initialServer || TEAM1, updated.startedAt)));
    }
  };

  // Pomyłka na starcie: zamiana pierwszego serwującego (punkty i wynik przeliczają się).
  const handleSwapServer = () => {
    setOptionsOpen(false);
    if (!confirm(tr("tracker.swapServerConfirm"))) return;
    const updated = storage.updateMatch(match.id, buildSwapServerPatch(match));
    setMatch(updated);
    if (updated.liveShareEnabled && updated.initialServer) {
      publishLiveScore(updated.id, buildLivePayload(updated, computeScore(updated.rules, updated.pointLog, updated.initialServer || TEAM1, updated.startedAt)));
    }
  };

  const handlePickFinalSet = (superTb) => {
    const updated = storage.updateMatch(match.id, { rules: { ...match.rules, finalSetSuperTiebreak: superTb }, finalSetChosen: true });
    setMatch(updated);
    if (updated.liveShareEnabled) {
      publishLiveScore(updated.id, buildLivePayload(updated, computeScore(updated.rules, updated.pointLog, updated.initialServer || TEAM1, updated.startedAt)));
    }
  };

  // Krecz / walkower / dyskwalifikacja: mecz kończy się przed czasem, wygrywa
  // rywal; punkty zagrane do tej chwili zostają w statystykach.
  const handleEndEarly = (reason, loserTeam) => {
    const updated = storage.updateMatch(match.id, { status: "completed", endReason: reason, resultWinner: otherTeam(loserTeam), endedAt: activeNow });
    setSaveFailed(storage.lastSaveFailed());
    setMatch(updated);
    setEndingMatch(false);
    if (updated.liveShareEnabled && updated.initialServer) {
      publishLiveScore(updated.id, buildLivePayload(updated, computeScore(updated.rules, updated.pointLog, updated.initialServer || TEAM1, updated.startedAt)));
    }
    onFinished(updated);
  };

  const namesButton = <MoreButton onClick={() => setOptionsOpen(true)} />;
  const namesModal = (
    <>
      {optionsOpen && (
        <MatchOptionsModal
          onEditNames={() => { setOptionsOpen(false); setEditingNames(true); }}
          onEndEarly={() => { setOptionsOpen(false); setEndingMatch(true); }}
          onSwapServer={match.initialServer && !(match.isDoubles && match.pointLog.length > 0) ? handleSwapServer : undefined}
          onClose={() => setOptionsOpen(false)}
        />
      )}
      {editingNames && (
        <EditNamesModal names={{ team1: match.team1.names || [], team2: match.team2.names || [] }} onSave={handleSaveNames} onClose={() => setEditingNames(false)} />
      )}
      {endingMatch && <EndMatchModal labels={{ team1: name1, team2: name2 }} onConfirm={handleEndEarly} onClose={() => setEndingMatch(false)} />}
    </>
  );
  // Po 1:1 w setach (mecz do 2 wygranych) i przed pierwszym punktem decydującego seta.
  const needFinalSetChoice = rules.sets === 3 && !match.finalSetChosen && match.status === "in_progress" &&
    score.sets.length === 2 && score.setsWonA === 1 && score.setsWonB === 1 &&
    score.curSetGamesA === score.setStartGames && score.curSetGamesB === score.setStartGames && score.game?.a === "0" && score.game?.b === "0";
  const finalSetModal = needFinalSetChoice && (
    <FinalSetModal superTb={!!rules.finalSetSuperTiebreak} superTo={rules.finalSetSuperTiebreakTo} onPick={handlePickFinalSet} onUndo={handleUndo} />
  );

  // Główny zawodnik ze strony startowej ma guzik po wybranej stronie.
  const swapSides = shouldSwapSides(getProfile(), match);
  // ── Ekran "Kto serwuje?" (tylko raz, na starcie meczu) ─────────────────────
  if (!match.initialServer) {
    return (
      <FullScreen>
        <TopBar title={`${name1} vs. ${name2}`} onBack={onBack} right={namesButton} />
        <div style={{ display: "flex", justifyContent: "center", padding: "12px 16px 0" }}>{liveShareButton}</div>
        <div style={{ padding: 16, textAlign: "center", fontSize: 15, fontWeight: 700, color: t.textSub }}>
          {tr("tracker.whoServes")}
        </div>
        {match.isDoubles ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, paddingBottom: "var(--sab)" }}>
            <div style={{ flex: 1, display: "flex", gap: 2 }}>
              {(match.team1.names || []).map((nm) => (
                <button key={nm} onClick={() => handleSelectServer(TEAM1, nm)} style={{
                  flex: 1, background: t.bigA.bg, color: t.bigA.fg, border: "none",
                  fontSize: 16, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
                }}>{nm}<br /><span style={{ fontSize: 11, fontWeight: 500 }}>{tr("tracker.serves")}</span></button>
              ))}
            </div>
            <div style={{ flex: 1, display: "flex", gap: 2 }}>
              {(match.team2.names || []).map((nm) => (
                <button key={nm} onClick={() => handleSelectServer(TEAM2, nm)} style={{
                  flex: 1, background: t.bigB.bg, color: t.bigB.fg, border: "none",
                  fontSize: 16, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
                }}>{nm}<br /><span style={{ fontSize: 11, fontWeight: 500 }}>{tr("tracker.serves")}</span></button>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, display: "flex", flexDirection: swapSides ? "row-reverse" : "row", gap: 2, paddingBottom: "var(--sab)" }}>
            <button onClick={() => handleSelectServer(TEAM1)} style={{
              flex: 1, background: t.bigA.bg, color: t.bigA.fg, border: "none",
              fontSize: 18, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
            }}>{name1}<br /><span style={{ fontSize: 12, fontWeight: 500 }}>{tr("tracker.serves")}</span></button>
            <button onClick={() => handleSelectServer(TEAM2)} style={{
              flex: 1, background: t.bigB.bg, color: t.bigB.fg, border: "none",
              fontSize: 18, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
            }}>{name2}<br /><span style={{ fontSize: 12, fontWeight: 500 }}>{tr("tracker.serves")}</span></button>
          </div>
        )}
        {namesModal}
      </FullScreen>
    );
  }

  // ── Debel: kolejność serwisu drugiej drużyny ustalamy dopiero, gdy przychodzi
  // jej pierwszy gem serwisowy w meczu — nie wcześniej (tak jak w prawdziwym
  // tenisie: para przyjmująca ogłasza kolejność serwisu dopiero na początku
  // własnego pierwszego gemu serwisowego, może się jeszcze rozmyślić do tego
  // momentu). Blokuje wprowadzanie punktów tego gemu, dopóki nie odpowie.
  // Warunek "gem jeszcze bez punktów" chroni przed retrospektywnym pytaniem
  // w środku już trwającego gema — np. dla meczu deblowego założonego przed
  // wprowadzeniem tej funkcji, gdzie serverOrder nigdy nie zostało ustawione.
  const currentGameHasNoPoints = score.game && score.game.a === "0" && score.game.b === "0";
  if (match.isDoubles && score.server && !score.matchWinner && !match.serverOrder?.[score.server] && currentGameHasNoPoints) {
    const team = score.server;
    const names = (team === TEAM1 ? match.team1.names : match.team2.names) || [];
    const teamName = teamLabel(team, match.team1.names, match.team2.names, tr("common.player1"), tr("common.player2"));
    return (
      <FullScreen>
        <TopBar title={`${name1} vs. ${name2}`} onBack={onBack} right={namesButton} />
        <div style={{ display: "flex", justifyContent: "center", padding: "12px 16px 0" }}>{liveShareButton}</div>
        <div style={{ padding: 16, textAlign: "center", fontSize: 15, fontWeight: 700, color: t.textSub }}>
          {tr("tracker.whoServesOtherTeam", { team: teamName })}
        </div>
        <div style={{ flex: 1, display: "flex", gap: 2, paddingBottom: "var(--sab)" }}>
          {names.map((nm, i) => (
            <button key={nm} onClick={() => handlePickOtherTeamServer(team, nm)} style={{
              flex: 1, background: i === 0 ? t.bigA.bg : t.bigB.bg, color: i === 0 ? t.bigA.fg : t.bigB.fg, border: "none",
              fontSize: 18, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
            }}>{nm}<br /><span style={{ fontSize: 12, fontWeight: 500 }}>{tr("tracker.serves")}</span></button>
          ))}
        </div>
        {namesModal}
      </FullScreen>
    );
  }

  // ── Debel: nowy set → każda para wskazuje serwującego na swój pierwszy gem ──
  // Super tie-break: serwują na zmianę obie pary (1-2-2-2…), więc pytamy obie, zanim padnie pierwszy punkt.
  // Przed pytaniem o serwującego decydującego seta wybieramy jego rodzaj (finalSetModal).
  const setIdxNow = score.sets.length;
  const gamesInSetNow = score.curSetGamesA + score.curSetGamesB - 2 * score.setStartGames;
  const inSuperTb = !!score.game?.isSuperTiebreak;
  const needsSetOrder = (team) => !(match.serverOrderBySet?.[setIdxNow]?.[team]);
  const askTeam = !score.server ? null : needsSetOrder(score.server) ? score.server : inSuperTb && needsSetOrder(otherTeam(score.server)) ? otherTeam(score.server) : null;
  if (match.isDoubles && setIdxNow >= 1 && askTeam && !score.matchWinner && !needFinalSetChoice && (!score.game?.isTiebreak || inSuperTb) && gamesInSetNow <= 1 && currentGameHasNoPoints) {
    const team = askTeam;
    const names = (team === TEAM1 ? match.team1.names : match.team2.names) || [];
    const teamName = teamLabel(team, match.team1.names, match.team2.names, tr("common.player1"), tr("common.player2"));
    return (
      <FullScreen>
        <TopBar title={`${name1} vs. ${name2}`} onBack={onBack} right={namesButton} />
        <div style={{ padding: 16, textAlign: "center", fontSize: 15, fontWeight: 700, color: t.textSub }}>
          {tr("tracker.whoServesSet", { n: setIdxNow + 1, team: teamName })}
        </div>
        <div style={{ flex: 1, display: "flex", gap: 2, paddingBottom: "var(--sab)" }}>
          {names.map((nm, i) => (
            <button key={nm} onClick={() => handlePickSetServer(setIdxNow, team, nm)} style={{
              flex: 1, background: i === 0 ? t.bigA.bg : t.bigB.bg, color: i === 0 ? t.bigA.fg : t.bigB.fg, border: "none",
              fontSize: 18, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
            }}>{nm}<br /><span style={{ fontSize: 12, fontWeight: 500 }}>{tr("tracker.serves")}</span></button>
          ))}
        </div>
        {namesModal}
      </FullScreen>
    );
  }

  // ── Nagłówek wyniku (wspólny dla wszystkich głębokości) ────────────────────
  // Komórka seta: gemy, a przy przegranym tie-breaku małe punkty przegranego
  // (7-6 z indeksem); super tie-break pokazuje punkty.
  const setCell = (s, side) => {
    const own = side === 0 ? s.a : s.b;
    if (!s.tiebreak) return own;
    const tbOwn = side === 0 ? s.tiebreak.a : s.tiebreak.b;
    const tbOther = side === 0 ? s.tiebreak.b : s.tiebreak.a;
    return <>{own}{tbOwn < tbOther && <sup style={{ fontSize: 9, marginLeft: 1 }}>{tbOwn}</sup>}</>;
  };
  const setCols = score.sets.map((s) => [setCell(s, 0), setCell(s, 1)]);
  // W deblu, jeśli ustalono kolejność serwisu (serverOrder), piłeczka trafia
  // przy konkretnym zawodniku zamiast całej drużyny — patrz
  // currentServerPlayerName (w tie-breaku świadomie brak, rotacja punkt po
  // punkcie między 4 osobami nie jest tu liczona, patrz scoringEngine.js).
  const servingPlayer = currentServerPlayerName(match, score);
  // Tarcza kręci się do przodu po wygranym gemie (liczba ukończonych gemów
  // wzrosła względem stanu bez ostatniego punktu), przy cofnięciu — wstecz.
  const prevScore = match.pointLog.length ? computeScore(rules, match.pointLog.slice(0, -1), match.initialServer || TEAM1, match.startedAt) : null;
  const gameEnded = !!prevScore && score.completedGames > prevScore.completedGames;
  const changeover = isChangeover(score, match.pointLog.length > 0);
  const gameStatus = changeover ? "changeover" : score.game && !score.game.isTiebreak
    ? (score.game.a === "Ad" || score.game.b === "Ad" ? "advantage" : score.game.deuce ? "deuce" : null)
    : null;
  const Header = (
    <div style={{ background: "transparent", flexShrink: 0, padding: compact ? "4px 16px 6px" : "12px 16px 14px" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: compact ? 5 : 8, marginBottom: compact ? 6 : 12 }}>
        {[
          { team: TEAM1, name: name1 },
          { team: TEAM2, name: name2 },
        ].map(({ team, name }, rowIdx) => (
          <div key={team} style={{
            display: "flex", alignItems: "center", gap: 8, padding: compact ? "5px 14px" : "10px 14px", minHeight: compact ? 40 : 52,
            background: (score.pointServer ?? score.server) === team && !score.matchWinner ? t.tonal : t.surface,
            border: `1px solid ${(score.pointServer ?? score.server) === team && !score.matchWinner ? `${t.accent}66` : t.glassLine}`,
            borderRadius: t.rMd,
          }}>
            <span style={{ flex: 1, fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {match.isDoubles ? (
                <>
                  {(team === TEAM1 ? match.team1.names : match.team2.names).map((nm, i) => (
                    <span key={nm} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      {i > 0 && <span style={{ color: t.textMuted, fontWeight: 400 }}> / </span>}
                      {nm}
                      {(score.pointServer ?? score.server) === team && !score.matchWinner && servingPlayer === nm && <TennisBall size={20} />}
                    </span>
                  ))}
                  {(score.pointServer ?? score.server) === team && !score.matchWinner && !servingPlayer && <TennisBall size={20} />}
                </>
              ) : (
                <>{name} {(score.pointServer ?? score.server) === team && !score.matchWinner && <TennisBall />}</>
              )}
            </span>
            {setCols.map((cols, i) => (
              <span key={i} style={{ minWidth: 22, textAlign: "center", fontSize: 14, color: t.textMuted }}>{cols[rowIdx]}</span>
            ))}
            <span style={{
              width: 26, textAlign: "center", fontSize: 24, lineHeight: 1, fontWeight: 800, fontFamily: t.fontScore,
              color: t.danger,
            }}>{rowIdx === 0 ? score.curSetGamesA : score.curSetGamesB}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
        {score.game ? (
          <ScoreBoard
            style={scoreStyle} labels={[score.game.a, score.game.b]} server={score.game.server}
            tiebreak={score.game.isTiebreak} gameEnded={gameEnded}
            tbTarget={score.game.isSuperTiebreak ? rules.finalSetSuperTiebreakTo : (score.setsWonA + score.setsWonB === rules.sets - 1 && rules.finalSetTiebreakTo ? rules.finalSetTiebreakTo : rules.tiebreakTo)}
          />
        ) : <span style={{ fontSize: 22, fontWeight: 800, color: t.accent }}>—</span>}
      </div>
      {(score.game?.isTiebreak || score.isMatchPoint || gameStatus) && (
        <div style={{ textAlign: "center", marginTop: 8 }}>
          {score.game?.isTiebreak && <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.05em", color: t.textMuted }}>{tr("tracker.tiebreakBadge")}</span>}
          {gameStatus && <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.12em", color: changeover ? t.accent : t.textSub }}>{tr("tracker." + gameStatus)}</span>}
          {score.isMatchPoint && <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.05em", color: t.danger, marginLeft: 8 }}>{tr("tracker.matchPointBadge")}</span>}
        </div>
      )}
    </div>
  );

  // Zegary: mecz liczy się od startedAt, bieżący punkt od ostatniego zapisanego
  // punktu (albo od startu seta/meczu, jeśli jeszcze żaden punkt w secie nie
  // padł — stąd świadoma nieścisłość na pierwszym punkcie nowego seta, patrz
  // time.js). `now` tyka co sekundę tylko podczas trwania meczu.
  const lastPointAt = match.pointLog.length ? match.pointLog[match.pointLog.length - 1].t : null;
  const pointStartRef = lastPointAt ?? score.currentSetStartedAt ?? match.startedAt;
  // Główny zegar to czas całkowity (pauzy go nie zatrzymują); gdy były przerwy,
  // obok pokazujemy czas czystej gry.
  const matchClock = match.startedAt != null && (
    <>
      <span title={tr("tracker.totalClockTitle")}><ClockChip ms={now - match.startedAt} tone="accent" pulse /></span>
      {!narrow && (paused || pausedMs > 0) && (
        <span title={tr("tracker.playClockTitle")}><ClockChip ms={activeNow - match.startedAt} tone="muted" small /></span>
      )}
    </>
  );
  // Progi jak w prawdziwym zegarze serwisowym ATP/WTA (25s na serwis) —
  // ostrzega kolorem, że wymiana/przerwa się przeciąga.
  const pointElapsedMs = pointStartRef != null ? activeNow - pointStartRef : null;
  const pointClockTone = pointElapsedMs == null || paused ? "muted" : pointElapsedMs >= 25000 ? "danger" : pointElapsedMs >= 15000 ? "warning" : "muted";

  const isBasic = match.trackingDepth === "basic" || match.trackingDepth === "double_faults"; // bez etapów serwisu
  const stageLabel = stage.name === "serve1" ? tr("tracker.stage.serve1")
    : stage.name === "serve2" ? tr("tracker.stage.serve2")
    : stage.name === "rally" ? tr("tracker.stage.rally")
    : tr("tracker.stage.pointEnd");
  // Zmiana stron: po nieparzystym gemie w secie albo po zakończonym secie, gdy
  // trwa świeży gem 0:0. Wtedy chip pauzy jest podświetlony.
  const atBreak = !paused && changeover;
  const notStarted = match.startedAt == null;
  const canUndo = match.pointLog.length > 0 || stage.name !== "serve1";
  const PauseChip = (
    <button onClick={notStarted ? handleStart : paused ? handleResume : handlePause} aria-pressed={paused} aria-label={notStarted ? tr("tracker.start") : paused ? tr("tracker.resume") : tr("tracker.pause")} title={notStarted ? tr("tracker.start") : paused ? tr("tracker.resume") : tr("tracker.pause")} style={{
      background: paused || notStarted ? t.accent : atBreak ? t.tonalStrong : t.tonal,
      color: paused || notStarted ? "#0A0A12" : t.text,
      border: `1px solid ${paused || atBreak ? t.accent : "transparent"}`,
      borderRadius: 999, padding: "0 14px", minWidth: 44, flexShrink: 0, justifyContent: "center", minHeight: 40, fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
      display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap",
    }}><Icon name={paused || notStarted ? "play" : "pause"} size={20} /></button>
  );
  const pausedStyle = paused || notStarted ? { opacity: 0.4, pointerEvents: "none" } : null;
  const TopRow = (
    <div style={{ display: "flex", alignItems: "center", padding: "2px 12px 6px", gap: 6, justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: "1 1 0", overflow: "hidden" }}>
        {liveShareButton}
        {!isBasic && (
          <span style={{ fontSize: 12, fontWeight: 650, color: t.textSub, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" }}>
            {stageLabel}
          </span>
        )}
        {pointElapsedMs != null && (
          <span title={tr("tracker.pointClockTitle")}>
            <ClockChip ms={pointElapsedMs} tone={pointClockTone} pulse={pointClockTone === "danger"} small />
          </span>
        )}
      </div>
      {PauseChip}
      <button onClick={handleUndo} disabled={!canUndo || notStarted} style={{
        background: canUndo ? t.tonal : "transparent", border: "none",
        color: canUndo ? t.text : t.textMuted, borderRadius: 999, padding: "0 14px", minHeight: 40,
        fontWeight: 650, fontSize: 13, cursor: canUndo ? "pointer" : "default", fontFamily: "inherit",
        display: "flex", alignItems: "center", gap: 6, opacity: canUndo ? 1 : 0.6,
      }} aria-label={tr("common.undo")}><Icon name="undo" size={18} />{narrow ? null : tr("common.undo")}</button>
    </div>
  );

  // ── BASIC: dwa duże przyciski, bez śledzenia serwisu ───────────────────────
  // Mecze lecą szybko — wszystkie przyciski muszą się mieścić bez przewijania,
  // więc dzielą dostępną wysokość między siebie (flex), zamiast mieć sztywne
  // rozmiary.
  if (match.trackingDepth === "basic" || match.trackingDepth === "double_faults") {
    const dfOnly = match.trackingDepth === "double_faults";
    const srvTeam = score.pointServer ?? score.server;
    const srvName = servingPlayer || (srvTeam === TEAM1 ? name1 : name2);
    return (
      <FullScreen>
        <TopBar title={`${name1} vs. ${name2}`} onBack={onBack} right={<>{matchClock}{namesButton}</>} />
        {saveFailed && <div role="alert" style={{ background: t.danger, color: "#fff", padding: "6px 12px", fontSize: 13, fontWeight: 650, textAlign: "center" }}>{tr("tracker.saveFailed")}</div>}
        {Header}
        {TopRow}
        <div style={{ flex: 1, minHeight: 0, padding: "8px 16px calc(16px + var(--sab))", display: "flex", flexDirection: "column", gap: 12, ...pausedStyle }}>
          <div style={{ flex: dfOnly ? 3 : 1, minHeight: 0, display: "flex", flexDirection: "row", gap: 12 }}>
            {(swapSides ? [TEAM2, TEAM1] : [TEAM1, TEAM2]).map((tm) => (
              <BigButton key={tm} label={tr("tracker.pointFor", { name: tm === TEAM1 ? name1 : name2 })}
                color={tm === TEAM1 ? t.bigA.bg : t.bigB.bg} textColor={tm === TEAM1 ? t.bigA.fg : t.bigB.fg}
                onClick={() => commitPoint(tm)} style={{ flex: 1, minHeight: 0, height: "100%" }} />
            ))}
          </div>
          {dfOnly && (
            <BigButton label={tr("tracker.doubleFault")} sub={srvName} color={t.danger}
              onClick={() => commitPoint(otherTeam(srvTeam), { serve: "2nd", serveResult: "doubleFault", endType: "doubleFault" })}
              style={{ flex: 1.2, minHeight: 0 }} />
          )}
        </div>
        {namesModal}{finalSetModal}
      </FullScreen>
    );
  }

  // ── INTERMEDIATE / ADVANCED / ADVANCED+RALLIES ─────────────────────────────
  const pointServer = score.pointServer ?? score.server;
  const returner = otherTeam(pointServer);

  const goToPointEnd = (serveUsed) => setStage((s) => ({ ...s, name: "point-end", serveUsed }));
  const goToRally = (serveUsed) => setStage((s) => ({ ...s, name: "rally", serveUsed, rallyCount: 0 }));

  const handleAce = (serveUsed) => commitPoint(pointServer, { serve: serveUsed, serveResult: "ace", endType: "ace" });
  const handleFault1 = () => {
    setStage((s) => ({ ...s, name: "serve2" }));
    if (match.liveShareEnabled && match.initialServer) publishLiveScore(match.id, buildLivePayload(match, score, true));
  };
  const handleDoubleFault = () => commitPoint(returner, { serve: "2nd", serveResult: "doubleFault", endType: "doubleFault" });
  const handleReturnWinner = (serveUsed) => commitPoint(returner, { serve: serveUsed, endType: "winner", endBy: returner });
  const handleReturnError = (serveUsed) => commitPoint(pointServer, { serve: serveUsed, endType: "unforcedError", endBy: returner });
  const handleBallInPlay = (serveUsed) => {
    if (match.trackingDepth === "advanced_rallies") goToRally(serveUsed);
    else goToPointEnd(serveUsed);
  };

  const commitRallyEnd = (endBy, endType) => {
    const extra = { serve: stage.serveUsed, endType, endBy };
    if (match.trackingDepth === "advanced" || match.trackingDepth === "advanced_rallies") {
      extra.shotType = stage.shotType;
      extra.atNet = stage.atNet;
    }
    if (match.trackingDepth === "advanced_rallies") {
      extra.rallyLength = stage.rallyCount;
    }
    const winner = endType === "winner" ? endBy : otherTeam(endBy);
    commitPoint(winner, extra);
  };

  // Mecze lecą szybko — każdy ekran punktowania musi się mieścić w całości
  // bez przewijania. Wiersze i przyciski dzielą dostępną wysokość przez flex
  // zamiast mieć sztywne rozmiary, więc dopasowują się do każdego ekranu.
  let body;
  if (stage.name === "serve1") {
    body = (
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 12, padding: "8px 16px calc(16px + var(--sab))" }}>
        <div style={{ flex: 1, display: "flex", gap: 12 }}>
          <BigButton label={tr("tracker.ace")} onClick={() => handleAce("1st")} color={t.success} style={{ flex: 1, minHeight: 0, height: "100%" }} />
          <BigButton label={tr("tracker.serveFault")} onClick={handleFault1} color="#7a7fb0" style={{ flex: 1, minHeight: 0, height: "100%" }} />
        </div>
        <BigButton label={tr("tracker.ballInPlay")} onClick={() => handleBallInPlay("1st")} color={t.secondary} style={{ flex: 1, minHeight: 0, height: "100%" }} />
      </div>
    );
  } else if (stage.name === "serve2") {
    body = (
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 12, padding: "8px 16px calc(16px + var(--sab))" }}>
        <div style={{ flex: 1, display: "flex", gap: 12 }}>
          <BigButton label={tr("tracker.returnWinner")} onClick={() => handleReturnWinner("2nd")} color={t.secondarySoft} style={{ flex: 1, minHeight: 0, height: "100%" }} />
          <BigButton label={tr("tracker.ace")} onClick={() => handleAce("2nd")} color={t.success} style={{ flex: 1, minHeight: 0, height: "100%" }} />
        </div>
        <div style={{ flex: 1, display: "flex", gap: 12 }}>
          <BigButton label={tr("tracker.returnError")} onClick={() => handleReturnError("2nd")} color="#7a7fb0" style={{ flex: 1, minHeight: 0, height: "100%" }} />
          <BigButton label={tr("tracker.doubleFault")} onClick={handleDoubleFault} color={t.danger} style={{ flex: 1, minHeight: 0, height: "100%" }} />
        </div>
        <BigButton label={tr("tracker.ballInPlay")} onClick={() => handleBallInPlay("2nd")} color={t.secondary} style={{ flex: 1, minHeight: 0, height: "100%" }} />
      </div>
    );
  } else if (stage.name === "rally") {
    body = (
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "clamp(6px, 2dvh, 16px)", padding: "clamp(8px, 2dvh, 24px) 24px calc(clamp(8px, 2dvh, 24px) + var(--sab))" }}>
        <div style={{ fontSize: 13, color: t.textSub }}>{tr("tracker.rallyCountLabel")}</div>
        <div style={{ fontSize: "clamp(40px, 8dvh, 64px)", lineHeight: 1.1, fontWeight: 800, color: t.accent }}>{stage.rallyCount}</div>
        <button onClick={() => setStage((s) => ({ ...s, rallyCount: s.rallyCount + 1 }))} style={{
          width: "clamp(80px, 16dvh, 120px)", height: "clamp(80px, 16dvh, 120px)", borderRadius: "50%", border: "none",
          background: t.secondary, color: "#fff", fontSize: 28, fontWeight: 800, cursor: "pointer", flexShrink: 0,
        }}>+1</button>
        <button onClick={() => setStage((s) => ({ ...s, name: "point-end" }))} style={{
          background: "none", border: `1px solid ${t.borderStrong}`, color: t.text,
          borderRadius: 10, padding: "10px 20px", fontWeight: 700, cursor: "pointer", fontFamily: "inherit", flexShrink: 0,
        }}>{tr("common.next")}</button>
      </div>
    );
  } else if (stage.name === "point-end") {
    const isAdvanced = match.trackingDepth === "advanced" || match.trackingDepth === "advanced_rallies";
    const ROWS = [
      { key: "winner", label: tr("tracker.winner"), color: t.success },
      { key: "forcedError", label: tr("tracker.forcedError"), color: "#7a7fb0" },
      { key: "unforcedError", label: tr("tracker.unforcedError"), color: t.danger },
    ];
    body = (
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: compact ? 6 : 10, padding: "8px 16px calc(16px + var(--sab))", overflowY: "auto" }}>
        {isAdvanced && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, flexShrink: 0 }}>
            <div style={{ display: "flex", gap: 8 }}>
              <Chip label={tr("tracker.forehand")} active={stage.shotType === "forehand"} onClick={() => setStage((s) => ({ ...s, shotType: "forehand" }))} />
              <Chip label={tr("tracker.backhand")} active={stage.shotType === "backhand"} onClick={() => setStage((s) => ({ ...s, shotType: "backhand" }))} />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <Chip label={tr("tracker.atNet")} active={stage.atNet} onClick={() => setStage((s) => ({ ...s, atNet: !s.atNet }))} color={t.secondarySoft} />
              <Chip label={tr("tracker.baseline")} active={!stage.atNet} onClick={() => setStage((s) => ({ ...s, atNet: false }))} color={t.secondarySoft} />
            </div>
          </div>
        )}
        <div style={{ fontSize: 11, fontWeight: 800, color: t.textMuted, textTransform: "uppercase", flexShrink: 0 }}>{tr("tracker.pointEndedBy")}</div>
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {ROWS.map((row) => (
            <div key={row.key} style={{ flex: 1, display: "flex", gap: 8 }}>
              {(swapSides ? [TEAM2, TEAM1] : [TEAM1, TEAM2]).map((tm) => (
                <BigButton key={tm} label={tm === TEAM1 ? name1 : name2} sub={row.label} color={row.color}
                  onClick={() => commitRallyEnd(tm, row.key)} style={{ flex: 1, minHeight: 0, height: "100%" }} />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <FullScreen>
      <TopBar title={`${name1} vs. ${name2}`} onBack={onBack} right={<>{matchClock}{namesButton}</>} />
      {saveFailed && <div role="alert" style={{ background: t.danger, color: "#fff", padding: "6px 12px", fontSize: 13, fontWeight: 650, textAlign: "center" }}>{tr("tracker.saveFailed")}</div>}
      {Header}
      {TopRow}
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", ...pausedStyle }}>{body}</div>
      {namesModal}{finalSetModal}
    </FullScreen>
  );
}
