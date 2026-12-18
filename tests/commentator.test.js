import { describe, it, expect } from "vitest";
import { commentaryFor, speakNames, pickVoice, spokenDuration } from "../share-site/commentator.js";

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
    expect(commentaryFor(base, at({ pts: [1, 0], matchWinner: "team1" }))).toBe("Gem, set i mecz! Mecz wygrywa Iga.");
  });
  it("podsumowanie meczu: zwycięzca, sety z perspektywy zwycięzcy, czas", () => {
    const end = { pts: [1, 0], matchWinner: "team2", sets: ["3-6", "4-6"], dur: 80 * 60000 };
    expect(commentaryFor(base, at(end))).toBe("Gem, set i mecz! Mecz wygrywa Alicja. Pierwszy set: sześć trzy. Drugi set: sześć cztery. Mecz trwał godzinę i dwadzieścia minut.");
    expect(commentaryFor(base, at({ ...end, matchWinner: "team1", t1: ["A", "B"], dur: undefined }))).toContain("Mecz wygrywają A i B.");
  });
  it("czas po polsku", () => {
    const m = (x) => spokenDuration(x * 60000);
    expect([m(25), m(60), m(65), m(120), m(122), m(181), m(0), m(51), m(41), m(11)]).toEqual([
      "dwadzieścia pięć minut", "godzinę", "godzinę i pięć minut", "dwie godziny", "dwie godziny i dwie minuty",
      "trzy godziny i minutę", "krócej niż minutę", "pięćdziesiąt jeden minut", "czterdzieści jeden minut", "jedenaście minut"]);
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
