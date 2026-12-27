import { describe, it, expect, vi } from "vitest";
import { commentaryFor as cf, newState, speakNames, pickVoice, spokenDuration, viewerLang, currentScore, speak, stopSpeaking } from "../share-site/commentator.js";

const base = { v: 2, t1: ["Iga Kowalska"], t2: ["Alicja Nowak"], sets: ["0-0"], pts: [0, 0], gameA: 0, gameB: 0, server: "team1" };
const commentaryFor = (p, c, st) => cf(p, c, st || newState(() => 0)); // rnd=0: zawsze pierwszy wariant
const at = (o) => ({ ...base, ...o });

describe("komentator", () => {
  it("samo imię, pełne gdy imiona się powtarzają", () => {
    expect(speakNames(["Iga Kowalska"], ["Alicja Nowak"])).toEqual(["Iga", "Alicja"]);
    expect(speakNames(["Alicja Kowalska"], ["alicja Nowak"])).toEqual(["Alicja Kowalska", "alicja Nowak"]);
    expect(speakNames(["Ola K", "Ewa M"], ["Ola N", "Ewa P"])).toEqual(["Ola K i Ewa M", "Ola N i Ewa P"]);
  });
  it("punkt i wynik", () => {
    expect(commentaryFor(base, at({ pts: [1, 0], gameA: 15 }))).toBe("Punkt: Iga. Iga prowadzi piętnaście zero.");
  });
  it("nic na pierwszej migawce ani bez nowego punktu", () => {
    expect(commentaryFor(null, base)).toBeNull();
    expect(commentaryFor(base, base)).toBeNull();
  });
  it("gem, równowaga, piłki decydujące, podwójny błąd", () => {
    expect(commentaryFor(at({ pts: [3, 1], sets: ["0-0"] }), at({ pts: [4, 1], sets: ["1-0"] }))).toBe("Gem: Iga. Iga prowadzi jeden zero w gemach.");
    expect(commentaryFor(at({ pts: [2, 3] }), at({ pts: [2, 4], ss: "deuce" }))).toBe("Punkt: Alicja. Równowaga.");
    expect(commentaryFor(base, at({ pts: [0, 1], ss: "breakpoint" }))).toContain("Alicja ma break pointa!");
    expect(commentaryFor(base, at({ pts: [1, 0], ss: "setpoint" }))).toContain("Piłka setowa!");
    expect(commentaryFor(base, at({ pts: [0, 1], df: 5 }))).toMatch(/^Drugi serwis też błędny\. Podwójny błąd: Iga\. Punkt: Alicja\./);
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

  it("warianty się nie powtarzają dwa razy z rzędu", () => {
    const st = newState(Math.random), jest = [];
    for (let i = 0; i < 40; i++) jest.push(cf(at({ pts: [i, 0] }), at({ pts: [i + 1, 0], ss: "setpoint" }), st).includes("Jest piłka"));
    for (let i = 1; i < jest.length; i++) expect(jest[i]).not.toBe(jest[i - 1]);
  });
  it("seria punktów od trzech (3, 5, 7), seria gemów od trzech", () => {
    const st = newState(() => 0);
    let p = base; const r = [];
    for (let i = 1; i <= 5; i++) { const c = at({ pts: [i, 0], gameA: 40 }); r.push(commentaryFor(p, c, st)); p = c; }
    expect(r[1]).not.toContain("z rzędu");
    expect(r[2]).toContain("Iga zdobywa trzy punkty z rzędu.");
    expect(r[3]).not.toContain("z rzędu");
    expect(r[4]).toContain("pięć punktów z rzędu");
    const s2 = newState(() => 0); let q = at({ pts: [0, 0], sets: ["0-0"] }); const g = [];
    ["1-0", "2-0", "3-0"].forEach((row, i) => { const c = at({ pts: [4 * (i + 1), 0], sets: [row] }); g.push(commentaryFor(q, c, s2)); q = c; });
    expect(g[1]).not.toContain("z rzędu");
    expect(g[2]).toContain("Iga wygrywa już trzy gemy z rzędu.");
  });
  it("obroniony break point, podwójne błędy z rzędu, koniec seta", () => {
    expect(commentaryFor(at({ ss: "breakpoint", pts: [0, 1] }), at({ pts: [1, 1] }))).toContain("Iga broni break pointa!");
    const st = newState(() => 0);
    const a = at({ pts: [0, 1], df: 1 }), b = at({ pts: [0, 2], df: 2 });
    expect(commentaryFor(base, a, st)).toContain("Podwójny błąd: Iga.");
    expect(commentaryFor(a, b, st)).toContain("Dwa podwójne błędy z rzędu: Iga.");
    const c = at({ pts: [1, 2], df: 2 }), d = at({ pts: [1, 3], df: 3 });
    commentaryFor(b, c, st);
    expect(commentaryFor(c, d, st)).not.toContain("z rzędu"); // seria przerwana zwykłym punktem
    expect(commentaryFor(at({ sets: ["5-4"], pts: [0, 0] }), at({ sets: ["6-4"], pts: [1, 0] }))).toBe("Set: Iga. Sześć cztery. Przerwa między setami.");
    expect(commentaryFor(at({ sets: ["5-4"], pts: [0, 0] }), at({ sets: ["5-5"], pts: [0, 1] }))).toBe("Gem: Alicja. Pięć pięć w gemach.");
  });

  it("język z systemu widza: polski tylko dla polskiego, inaczej angielski", () => {
    expect(viewerLang({ languages: ["pl-PL", "en"] })).toBe("pl");
    expect(viewerLang({ language: "pl" })).toBe("pl");
    expect(viewerLang({ languages: ["en-GB", "pl"] })).toBe("en");
    expect(viewerLang({ languages: ["de-DE"] })).toBe("en");
    expect(viewerLang({})).toBe("en");
  });
  it("angielski: punkt, wynik, imiona, piłki, serie, podsumowanie, czas", () => {
    const en = (p, c, st) => cf(p, c, st || newState(() => 0), "en");
    expect(en(base, at({ pts: [1, 0], gameA: 15 }))).toBe("Point, Iga. Iga leads fifteen love.");
    expect(speakNames(["Alicja Kowalska"], ["Alicja Nowak"], "en")).toEqual(["Alicja Kowalska", "Alicja Nowak"]);
    expect(speakNames(["Ola K", "Ewa M"], ["Ola N", "Ewa P"], "en")[0]).toBe("Ola K and Ewa M");
    expect(en(at({ pts: [0, 1] }), at({ pts: [0, 2], ss: "breakpoint" }))).toContain("Break point for Alicja!");
    expect(en(at({ ss: "breakpoint", pts: [0, 1] }), at({ pts: [1, 1] }))).toContain("Break point saved by Iga!");
    expect(en(base, at({ pts: [0, 1], df: 5 }))).toMatch(/^Second serve missed too\. Double fault, Iga\. Point, Alicja\./);
    const end = { pts: [1, 0], matchWinner: "team2", sets: ["3-6", "4-6"], dur: 80 * 60000 };
    expect(en(base, at(end))).toBe("Game, set and match! Alicja wins the match. First set: six three. Second set: six four. The match lasted one hour and twenty minutes.");
    expect(en(base, at({ ...end, matchWinner: "team1", t1: ["A", "B"] }))).toContain("A and B win the match.");
    expect([spokenDuration(61 * 60000, "en"), spokenDuration(125 * 60000, "en"), spokenDuration(100, "en")]).toEqual(["one hour and one minute", "two hours and five minutes", "less than a minute"]);
    const st = newState(() => 0); let p = base; const r = [];
    for (let i = 1; i <= 3; i++) { const c = at({ pts: [i, 0] }); r.push(cf(p, c, st, "en")); p = c; }
    expect(r[2]).toContain("Iga wins three points in a row.");
  });
  it("angielskie warianty też bez powtórzeń z rzędu", () => {
    const st = newState(Math.random), flags = [];
    for (let i = 0; i < 40; i++) flags.push(cf(at({ pts: [i, 0] }), at({ pts: [i + 1, 0], ss: "setpoint" }), st, "en").includes("We have"));
    for (let i = 1; i < flags.length; i++) expect(flags[i]).not.toBe(flags[i - 1]);
  });
  it("głos angielski: żeński wg kolejności, nie męski", () => {
    const v = (...n) => n.map((name) => ({ name, lang: "en-US" }));
    expect(pickVoice(v("Microsoft David", "Google US English", "Microsoft Aria Online (Natural)"), "en").name).toMatch(/Aria/);
    expect(pickVoice(v("Microsoft David", "Google US English"), "en").name).toBe("Google US English");
    expect(pickVoice(v("Microsoft David", "Female Zed"), "en").name).toBe("Female Zed");
    expect(pickVoice([{ name: "Zofia", lang: "pl-PL" }], "en")).toBeNull();
  });

  it("początek meczu: kto serwuje (po wyborze serwującego, przed pierwszym punktem)", () => {
    const pre = at({ server: null });
    expect(commentaryFor(pre, at({ server: "team2" }))).toBe("Mecz rozpoczyna Alicja.");
    expect(cf(pre, at({ server: "team1" }), newState(() => 0), "en")).toBe("Iga serves first.");
    expect(commentaryFor(pre, at({ server: "team1", t1: ["Ola K", "Ewa M"] }))).toBe("Mecz rozpoczynają Ola i Ewa.");
    expect(commentaryFor(pre, at({ server: "team1", t1: ["Alicja K"], t2: ["Alicja N"] }))).toBe("Mecz rozpoczyna Alicja K.");
    expect(commentaryFor(at({ server: "team1" }), at({ server: "team1" }))).toBeNull(); // bez zmiany serwującego cisza
    expect(commentaryFor(at({ server: "team1", pts: [1, 0] }), at({ server: "team2", pts: [1, 0] }))).toBeNull(); // zmiana serwisu w trakcie meczu to nie start
  });

  it("błąd pierwszego serwisu jest odróżniony od podwójnego błędu", () => {
    expect(commentaryFor(base, at({ s2: 1 }))).toBe("Błąd pierwszego serwisu: Iga. Drugi serwis.");
    expect(cf(base, at({ s2: 1, server: "team2" }), newState(() => 0), "en")).toBe("First serve fault, Alicja. Second serve.");
    expect(commentaryFor(at({ s2: 1 }), at({ s2: 1 }))).toBeNull(); // powtórzona migawka: cisza
    const df = commentaryFor(at({ s2: 1 }), at({ pts: [0, 1], df: 7 }));
    expect(df).toContain("Drugi serwis też błędny. Podwójny błąd: Iga.");
    expect(df).not.toContain("pierwszego");
  });

  it("wynik w punktach: prowadzący z imieniem, remis bez; tie-break słowami", () => {
    const sc = (a, b, o = {}) => commentaryFor(base, at({ pts: [1, 0], gameA: a, gameB: b, ...o }));
    expect(sc(30, 15)).toContain("Iga prowadzi trzydzieści piętnaście.");
    expect(sc(15, 30)).toContain("Alicja prowadzi trzydzieści piętnaście.");
    expect(sc(15, 15)).toContain("Piętnaście piętnaście.");
    expect(sc(5, 3, { ss: "tiebreak" })).toContain("Iga prowadzi pięć do trzech.");
    expect(sc(0, 1)).toContain("Alicja prowadzi jeden do zera.");
    expect(sc("3", "3", { ss: "changeover" })).toContain("Po trzy.");
    expect(sc("15", "13", { ss: "matchpoint" })).toContain("Iga prowadzi piętnaście do trzynastu.");
    expect(sc("21", "20")).toContain("Iga prowadzi dwadzieścia jeden do dwudziestu.");
    expect(sc("21", "23")).toContain("Alicja prowadzi dwadzieścia trzy do dwudziestu jeden.");
    expect(sc("24", "22")).toContain("Iga prowadzi dwadzieścia cztery do dwudziestu dwóch.");
    const en = (a, b) => cf(base, at({ pts: [1, 0], gameA: a, gameB: b }), newState(() => 0), "en");
    expect(en("5", "0")).toContain("Iga leads five to zero.");
    expect(en("3", "3")).toContain("Three all.");
    expect(currentScore(at({ ns: 0, sets: ["6-6"], pts: [30, 29], gameA: "2", gameB: "4" }))).toBe("Sześć sześć w gemach. Alicja prowadzi cztery do dwóch. Serwuje Iga.");
    expect(cf(base, at({ pts: [1, 0], gameA: 30, gameB: 30 }), newState(() => 0), "en")).toContain("Thirty all.");
  });
  it("gem: wynik w gemach, tie-break i zmiana stron, set z wynikiem", () => {
    const g = (rows, o = {}) => commentaryFor(at({ sets: ["2-3"], pts: [0, 0] }), at({ sets: [rows], pts: [1, 0], ...o }));
    expect(g("3-3")).toBe("Gem: Iga. Trzy trzy w gemach.");
    expect(g("4-3")).toBe("Gem: Iga. Iga prowadzi cztery trzy w gemach.");
    expect(commentaryFor(at({ sets: ["5-6"], pts: [0, 0] }), at({ sets: ["6-6"], pts: [1, 0], ss: "tiebreak" }))).toContain("Tie-break!");
    expect(g("3-3", { ss: "changeover" })).toContain("Zmiana stron.");
    expect(commentaryFor(at({ sets: ["5-4"], pts: [0, 0] }), at({ sets: ["5-5"], pts: [0, 1] }), newState(() => 0))).toBe("Gem: Alicja. Pięć pięć w gemach.");
  });
  it("piłka setowa i meczowa z imieniem, gdy aplikacja je przesłała", () => {
    expect(commentaryFor(base, at({ pts: [1, 0], ss: "setpoint", sw: "team2" }))).toContain("Piłka setowa: Alicja!");
    expect(cf(base, at({ pts: [1, 0], ss: "matchpoint", sw: "team1" }), newState(() => 0), "en")).toContain("Match point for Iga!");
    expect(commentaryFor(base, at({ pts: [1, 0], ss: "matchpoint" }))).toContain("Piłka meczowa!");
  });

  it("koniec seta rozpoznany po ns (także dla krótkich setów), z przerwą", () => {
    const s = (a, b) => commentaryFor(at({ sets: [a], ns: 0, pts: [0, 0] }), at({ sets: [b, "0-0"], ns: 1, pts: [1, 0] }));
    expect(s("3-2", "4-2")).toBe("Set: Iga. Cztery dwa. Przerwa między setami."); // set do 4 gemów
    expect(cf(at({ sets: ["5-4"], ns: 0, pts: [0, 0] }), at({ sets: ["6-4", "0-0"], ns: 1, pts: [1, 0] }), newState(() => 0), "en")).toBe("Set, Iga. Six four. Set break.");
  });
  it("cofnięty punkt zeruje serie, koniec meczu bez punktu (krecz) jest ogłoszony", () => {
    const st = newState(() => 0);
    let p = base;
    for (let i = 1; i <= 2; i++) { const c = at({ pts: [i, 0] }); commentaryFor(p, c, st); p = c; }
    expect(commentaryFor(p, at({ pts: [1, 0] }), st)).toBeNull(); // cofnięcie
    expect(commentaryFor(at({ pts: [1, 0] }), at({ pts: [2, 0] }), st)).not.toContain("z rzędu");
    const end = commentaryFor(at({ pts: [3, 1] }), at({ pts: [3, 1], matchWinner: "team1", sets: ["6-3", "2-0"], dur: 3600000 }));
    expect(end).toBe("Koniec meczu. Mecz wygrywa Iga. Pierwszy set: sześć trzy. Drugi set: dwa zero. Mecz trwał godzinę.");
  });
  it("mowa: kolejka zamiast przerywania, zdanie po zdaniu, stop czyści", () => {
    const spoken = [], pending = [];
    globalThis.SpeechSynthesisUtterance = function (text) { this.text = text; };
    globalThis.window = { speechSynthesis: { getVoices: () => [], speak: (u) => { spoken.push(u.text); pending.push(u); }, cancel: vi.fn() } };
    const finish = () => pending.shift().onend();
    speak("Punkt: Iga. Piętnaście zero.", "pl");
    speak("Gem: Iga.", "pl");
    expect(spoken).toEqual(["Punkt: Iga."]); // drugi komunikat czeka, nie ucina pierwszego
    finish(); expect(spoken).toEqual(["Punkt: Iga.", "Piętnaście zero."]);
    finish(); expect(spoken.at(-1)).toBe("Gem: Iga.");
    for (let i = 0; i < 6; i++) speak("Punkt " + i + ".", "pl"); // zaległości: najstarsze odpadają
    finish();
    stopSpeaking();
    pending.length = 0;
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();
    speak("Po stopie.", "pl");
    expect(spoken.at(-1)).toBe("Po stopie.");
    delete globalThis.window; delete globalThis.SpeechSynthesisUtterance;
  });
  it("mowa: gdy przeglądarka nie zgłosi końca zdania, komentator rusza dalej", () => {
    vi.useFakeTimers();
    const spoken = [];
    globalThis.SpeechSynthesisUtterance = function (text) { this.text = text; };
    globalThis.window = { speechSynthesis: { getVoices: () => [], speak: (u) => spoken.push(u.text), cancel: vi.fn() } };
    stopSpeaking();
    speak("Punkt: Iga. Równowaga.", "pl");
    vi.advanceTimersByTime(4000); expect(spoken).toEqual(["Punkt: Iga."]);
    vi.advanceTimersByTime(4000); expect(spoken).toEqual(["Punkt: Iga.", "Równowaga."]);
    stopSpeaking();
    vi.useRealTimers();
    delete globalThis.window; delete globalThis.SpeechSynthesisUtterance;
  });
  it("włączenie w trakcie meczu: aktualny wynik", () => {
    expect(currentScore(null)).toBe("");
    expect(currentScore(at({ ns: 0 }))).toBe("");
    const mid = at({ ns: 1, sets: ["6-3", "2-4"], pts: [40, 38], gameA: "30", gameB: "15", server: "team2" });
    expect(currentScore(mid)).toBe("Iga prowadzi jeden zero w setach. Alicja prowadzi cztery dwa w gemach. Iga prowadzi trzydzieści piętnaście. Serwuje Alicja.");
    expect(currentScore({ ...mid, gameA: "Ad", gameB: "40" }, "en")).toBe("Iga leads one love in sets. Alicja leads four two in games. Advantage, Iga. Alicja to serve.");
    expect(currentScore({ ...mid, gameA: "0", gameB: "0", sets: ["6-3", "0-0"] })).toBe("Iga prowadzi jeden zero w setach. Serwuje Alicja.");
    expect(currentScore({ ...mid, matchWinner: "team1", ns: 2, sets: ["6-3", "6-4"] })).toContain("Mecz wygrywa Iga.");
  });
  it("po drugim secie podaje wynik w setach", () => {
    expect(commentaryFor(at({ sets: ["6-3", "4-5"], ns: 1 }), at({ sets: ["6-3", "4-6", "0-0"], ns: 2, pts: [0, 1] }))).toBe("Set: Alicja. Sześć cztery. Jeden jeden w setach. Przerwa między setami.");
  });
  it("debel: błąd serwisu i podwójny błąd ogłasza serwującego zawodnika, nie parę", () => {
    const d = { t1: ["Iga Kowalska", "Ewa Nowak"], t2: ["Alicja Nowak", "Ola Zet"], sn: "Ewa Nowak" };
    expect(commentaryFor(at({ ...d, s2: undefined }), at({ ...d, s2: 1 }))).toContain("Ewa");
    expect(commentaryFor(at({ ...d }), at({ ...d, pts: [0, 1], df: 5 }))).toMatch(/Podwójny błąd: Ewa\./);
    const same = { ...d, t1: ["Ewa Kowalska", "Ewa Nowak"] };
    expect(commentaryFor(at(same), at({ ...same, pts: [0, 1], df: 5 }))).toMatch(/Podwójny błąd: Ewa Nowak\./);
  });
});
