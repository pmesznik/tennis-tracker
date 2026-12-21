import { describe, it, expect } from "vitest";
import { buildLiveExtras } from "../src/matchtracker/liveExtras.js";
import { computeScore } from "../src/matchtracker/scoringEngine.js";

const rules = { key: "best_of_3_tb", sets: 3, gamesPerSet: 6, noAd: false, tiebreakAt: 6, tiebreakTo: 7, finalSetSuperTiebreak: false, finalSetSuperTiebreakTo: 10 };
const mk = (winners, extra = {}) => ({
  rules, trackingDepth: "basic", initialServer: "team1", startedAt: 1000,
  pointLog: winners.map((w, i) => ({ winner: w, server: "team1", t: 2000 + i * 1000 })), ...extra,
});

describe("buildLiveExtras", () => {
  it("po zakończeniu meczu podaje całkowity czas (dur) z pauzami", () => {
    const m = mk(["team1"], { resultWinner: "team1", endedAt: 61000, pausedMs: 5000 });
    const e = buildLiveExtras(m, computeScore(rules, m.pointLog, "team1", m.startedAt), 99999);
    expect(e.dur).toBe(65000);
    expect(e.tm).toBeUndefined();
  });
  it("zegary, punkty i bieżący gem", () => {
    const m = mk(["team1", "team1", "team1", "team1", "team2", "team1"]);
    const sc = computeScore(rules, m.pointLog, "team1", m.startedAt);
    const e = buildLiveExtras(m, sc, 10000);
    expect(e.v).toBe(2);
    expect(e.ns).toBe(0);
    expect(e.ms).toBe(9000);
    expect(e.ps).toBe(10000 - 7000);
    expect(e.pts).toEqual([5, 1]);
    expect(e.gp).toBe("ba");
    expect(e.st1).toBeUndefined();
  });
  it("pauza zatrzymuje zegary", () => {
    const m = mk(["team1"], { pausedAt: 5000, pausedMs: 1000 });
    const sc = computeScore(rules, m.pointLog, "team1", m.startedAt);
    const e = buildLiveExtras(m, sc, 99999);
    expect(e.ms).toBe(5000 - 1000 - 1000);
  });
});

describe("buildLiveExtras punkty seta", () => {
  it("rozdziela gemy znakiem |", () => {
    const w = ["team1", "team1", "team1", "team1", "team2", "team1"];
    const m = mk(w);
    const sc = computeScore(rules, m.pointLog, "team1", m.startedAt);
    expect(buildLiveExtras(m, sc, 10000).sp).toBe("aaaa|ba");
  });
});

import { liveStatus } from "../src/matchtracker/liveExtras.js";
import { gamesLog } from "./helpers.js";
describe("liveStatus", () => {
  const run = (w, extra) => { const m = mk(w, extra); return liveStatus(m, computeScore(rules, m.pointLog, "team1", m.startedAt)); };
  it("równowaga i przewaga", () => {
    const d = ["team1", "team2", "team1", "team2", "team1", "team2"];
    expect(run(d).k).toBe("deuce");
    expect(run([...d, "team1"]).k).toBe("advantage");
  });
  it("break point: returner o krok od gema", () => {
    // team1 serwuje, team2 prowadzi 0:40
    expect(run(["team2", "team2", "team2"]).k).toBe("breakpoint");
  });
  it("piłka setowa i meczowa niesie, kto ją ma (w), gdy da się to ustalić", () => {
    // team2 serwuje... zaczynamy od 5:0 w gemach dla team1, potem 40:0 dla team1 w 6. gemie
    const sp = run([...gamesLog(["team1", "team1", "team1", "team1", "team1"]).map((p) => p.winner), "team1", "team1", "team1"]);
    expect(sp.k).toBe("setpoint");
    expect(sp.w).toBe("team1");
    const sp2 = run([...gamesLog(["team2", "team2", "team2", "team2", "team2"]).map((p) => p.winner), "team2", "team2", "team2"]);
    expect(sp2.k).toBe("setpoint");
    expect(sp2.w).toBe("team2");
  });
  it("bez napisu na początku gema", () => {
    expect(run([])).toBeNull();
  });
});

import { isChangeover } from "../src/matchtracker/gameFlow.js";
import { gamesLog, setSpec, rulesTb } from "./helpers.js";
import { computeScore as cs } from "../src/matchtracker/scoringEngine.js";

describe("zmiana stron", () => {
  const co = (spec) => isChangeover(cs(rulesTb, gamesLog(spec), "team1", 0), true);
  it("po nieparzystych gemach seta", () => {
    expect(co(["team1"])).toBe(true);
    expect(co(["team1", "team1"])).toBe(false);
    expect(co(["team1", "team1", "team1"])).toBe(true);
  });
  it("po secie 6:3 (9 gemów) tak, po 6:2 (8 gemów) nie", () => {
    expect(co(setSpec("team1", "team2", 6, 3))).toBe(true);
    expect(co(setSpec("team1", "team2", 6, 2))).toBe(false);
  });
});

import { matchTimes } from "../src/matchtracker/time.js";
describe("matchTimes", () => {
  it("całkowity = gra + pauzy", () => {
    expect(matchTimes({ startedAt: 1000, endedAt: 9000, pausedMs: 3000 })).toEqual({ totalMs: 11000, playMs: 8000 });
    expect(matchTimes({ startedAt: 1000, pausedAt: 5000, pausedMs: 1000 }, 7000)).toEqual({ totalMs: 6000, playMs: 3000 });
  });
});

describe("podwójny błąd na żywo", () => {
  it("df = czas ostatniego punktu, gdy był podwójnym błędem", () => {
    const m = mk(["team1"]);
    m.pointLog[0].endType = "doubleFault";
    m.pausedMs = 500;
    expect(buildLiveExtras(m, computeScore(rules, m.pointLog, "team1", 1000), 9000).df).toBe(2500);
    delete m.pointLog[0].endType;
    expect(buildLiveExtras(m, computeScore(rules, m.pointLog, "team1", 1000), 9000).df).toBeUndefined();
  });
});
