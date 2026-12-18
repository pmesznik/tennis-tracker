import { describe, it, expect } from "vitest";
import { commentaryFor, speakNames, pickVoice } from "../share-site/commentator.js";

const base = { v: 2, t1: ["Iga Kowalska"], t2: ["Alicja Nowak"], sets: ["0-0"], pts: [0, 0], gameA: 0, gameB: 0, server: "team1" };
const at = (o) => ({ ...base, ...o });

describe("komentator", () => {
  it("samo imię, pełne gdy imiona się powtarzają", () => {
    expect(speakNames(["Iga Kowalska"], ["Alicja Nowak"])).toEqual(["Iga", "Alicja"]);
    expect(speakNames(["Alicja Kowalska"], ["alicja Nowak"])).toEqual(["Alicja Kowalska", "alicja Nowak"]);
    expect(speakNames(["Ola K", "Ewa M"], ["Ola N", "Ewa P"])).toEqual(["Ola K i Ewa M", "Ola N i Ewa P"]);
  });
  it("punkt i wynik", () => {
    expect(commentaryFor(base, at({ pts: [1, 0], gameA: 15 }))).toBe("Punkt: Iga. piętnaście zero.");
  });
  it("nic na pierwszej migawce ani bez nowego punktu", () => {
    expect(commentaryFor(null, base)).toBeNull();
    expect(commentaryFor(base, base)).toBeNull();
  });
  it("gem, równowaga, piłki decydujące, podwójny błąd", () => {
    expect(commentaryFor(at({ pts: [3, 1], sets: ["0-0"] }), at({ pts: [4, 1], sets: ["1-0"] }))).toBe("Gem: Iga.");
    expect(commentaryFor(at({ pts: [2, 3] }), at({ pts: [2, 4], ss: "deuce" }))).toBe("Punkt: Alicja. Równowaga.");
    expect(commentaryFor(base, at({ pts: [0, 1], ss: "breakpoint" }))).toContain("Break point: Alicja!");
    expect(commentaryFor(base, at({ pts: [1, 0], ss: "setpoint" }))).toContain("Piłka setowa!");
    expect(commentaryFor(base, at({ pts: [0, 1], df: 5 }))).toMatch(/^Podwójny błąd: Iga\. Punkt: Alicja\./);
    expect(commentaryFor(base, at({ pts: [1, 0], matchWinner: "team1" }))).toBe("Gem, set i mecz! Wygrywa Iga!");
  });
  it("głos: damski polski przed męskim", () => {
    const v = [{ name: "Adam", lang: "pl-PL" }, { name: "Zofia", lang: "pl-PL" }, { name: "Zira", lang: "en-US" }];
    expect(pickVoice(v).name).toBe("Zofia");
    const names = (...n) => n.map((name) => ({ name, lang: "pl-PL" }));
    expect(pickVoice(names("Google polski", "Microsoft Paulina - Polish", "Microsoft Zofia Online (Natural) - Polish")).name).toMatch(/Zofia/);
    expect(pickVoice(names("Google polski", "Microsoft Paulina - Polish")).name).toMatch(/Paulina/);
    expect(pickVoice(names("Adam", "Google polski")).name).toBe("Google polski");
    expect(pickVoice([{ name: "Zira", lang: "en-US" }])).toBeNull();
  });
});
