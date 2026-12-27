import { describe, it, expect } from "vitest";
import { computeScore, PRESETS, TEAM1, TEAM2 } from "../src/matchtracker/scoringEngine.js";
import { dropUndoneServeOrder } from "../src/matchtracker/matchEdit.js";
import { earlySetsRow } from "../src/matchtracker/earlyEnd.js";
import { commentaryFor, newState } from "../share-site/commentator.js";
import { gamesLog, match, setSpec } from "./helpers.js";

const rules = PRESETS.best_of_3_super_tb;
const set1 = setSpec("team1", "team2", 6, 3);

describe("cofanie w deblu: odpowiedź na pytanie o serwującego", () => {
  const orders = { team1: ["A", "B"], team2: ["C", "D"] };
  const undo = (spec, extra) => {
    const m = match({ isDoubles: true, rules, serverOrder: orders, pointLog: gamesLog(spec), ...extra });
    const sc = (log) => computeScore(rules, log, TEAM1);
    return dropUndoneServeOrder(m, sc(m.pointLog), sc(m.pointLog.slice(0, -1)));
  };
  it("cofnięcie końca seta usuwa wybór na nowy set", () => {
    expect(undo(set1, { serverOrderBySet: { 1: { team2: ["C", "D"] } } })).toEqual({ serverOrderBySet: {} });
  });
  it("cofnięcie 1. gema seta usuwa tylko wybór drugiej pary", () => {
    expect(undo([...set1, "team1"], { serverOrderBySet: { 1: { team2: ["C", "D"], team1: ["B", "A"] } } })).toEqual({ serverOrderBySet: { 1: { team2: ["C", "D"] } } });
  });
  it("cofnięcie 1. gema meczu usuwa wybór drugiej pary, późniejszy gem niczego nie rusza", () => {
    expect(undo(["team1"])).toEqual({ serverOrder: { team1: ["A", "B"] } });
    expect(undo(["team1", "team1", "team2"])).toEqual({});
  });
});

describe("super tie-break w wyniku", () => {
  it("krecz w trakcie: punkty super tie-breaka zostają w wyniku", () => {
    const set2 = setSpec("team2", "team1", 6, 4);
    const log = gamesLog([...set1, ...set2]);
    for (const w of [TEAM1, TEAM1, TEAM1, TEAM2]) log.push({ winner: w, server: TEAM1, t: 9000 });
    expect(earlySetsRow(match({ rules, pointLog: log, endReason: "retired", resultWinner: TEAM1 }))).toEqual(["6-3", "4-6", "[3-1]", "Krecz"]);
  });
  const base = { v: 2, t1: ["Iga K"], t2: ["Ala N"], ns: 2, pts: [70, 68], gameA: "9", gameB: "7", server: "team1", sets: ["6-3", "4-6", "0-0"] };
  it("lektor podaje wynik super tie-breaka w podsumowaniu", () => {
    const end = { ...base, pts: [71, 68], sets: ["6-3", "4-6", "[10-7]"], matchWinner: "team1", ns: 3 };
    expect(commentaryFor(base, end, newState(() => 0))).toContain("Drugi set: cztery sześć. Super tie-break: dziesięć do siedmiu.");
    expect(commentaryFor(base, end, newState(() => 0), "en")).toContain("Super tiebreak: ten to seven.");
  });
  it("lektor zapowiada zmianę stron w tie-breaku", () => {
    const p = { ...base, pts: [60, 60], gameA: "3", gameB: "2" };
    expect(commentaryFor(p, { ...p, pts: [60, 61], gameB: "3", ss: "changeover" }, newState(() => 0))).toContain("Zmiana stron.");
  });
});
