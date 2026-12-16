import { describe, it, expect } from "vitest";
import { computeStats, visibleStats } from "../src/matchtracker/stats.js";

describe("stats", () => {
  it("tryb podwójnych błędów pokazuje tylko licznik PB", () => {
    const { stats } = computeStats([{ winner: "team2", server: "team1", serve: "2nd", endType: "doubleFault" }]);
    expect(visibleStats("double_faults", stats.team1)).toEqual({ doubleFaults: 1 });
    expect(visibleStats("basic", stats.team1)).toBe(stats.team1);
  });
  it("liczy asy, podwójne błędy, winnery i błędy", () => {
    const log = [
      { winner: "team1", server: "team1", endType: "ace" },
      { winner: "team2", server: "team1", endType: "doubleFault" },
      { winner: "team2", server: "team1", endType: "winner", endBy: "team2", rallyLength: 4 },
      { winner: "team1", server: "team1", endType: "unforcedError", endBy: "team2", rallyLength: 6, atNet: true },
    ];
    const { stats, avgRally } = computeStats(log);
    expect(stats.team1.aces).toBe(1);
    expect(stats.team1.doubleFaults).toBe(1);
    expect(stats.team2.winners).toBe(1);
    expect(stats.team2.unforcedErrors).toBe(1);
    expect(stats.team2.netPoints).toBe(1);
    expect(avgRally).toBe("5.0");
  });
  it("pusty log nie wywala", () => {
    expect(computeStats([]).avgRally).toBeNull();
  });
});
