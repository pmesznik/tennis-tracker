import { test, expect } from "vitest";
import { PRESETS, computeScore } from "../src/matchtracker/scoringEngine.js";

// Losowe mecze na wszystkich presetach (także ze startem setów od 2:2) muszą się
// zawsze kończyć, a ukończone sety nie mogą być remisowe.
test("losowe mecze zawsze się kończą poprawnym wynikiem", () => {
  for (const p of Object.values(PRESETS)) for (const setStartGames of [0, 2]) {
    const rules = { ...p, setStartGames };
    for (let i = 0; i < 100; i++) {
      const log = [];
      let s;
      do {
        log.push({ winner: Math.random() < 0.5 ? "team1" : "team2" });
        s = computeScore(rules, log, "team1");
      } while (!s.matchWinner && log.length < 600);
      expect(s.matchWinner, p.key).toBeTruthy();
      for (const st of s.sets) expect(st.a).not.toBe(st.b);
    }
  }
});
