// Komentator głosowy widoku na żywo: czysta logika komunikatów (testowana w tests/commentator.test.js)
// i odczyt przez Web Speech API. Komunikaty są w mianowniku ("Punkt: Iga"), bo imion nie odmieniamy.
const GAME = { 0: "zero", 15: "piętnaście", 30: "trzydzieści", 40: "czterdzieści" };
const first = (n) => String(n).trim().split(/\s+/)[0];

// Samo imię; imię i nazwisko tylko gdy obie strony mają takie samo imię (też w deblu: "A i B").
export function speakNames(t1, t2) {
  const short = (a) => (a || []).filter(Boolean).map(first).join(" i ");
  const full = (a) => (a || []).filter(Boolean).join(" i ");
  const s = [short(t1), short(t2)];
  if (s[0].toLowerCase() === s[1].toLowerCase()) return [full(t1) || "Gracz 1", full(t2) || "Gracz 2"];
  return [s[0] || "Gracz 1", s[1] || "Gracz 2"];
}

const NUM = ["zero", "jeden", "dwa", "trzy", "cztery", "pięć", "sześć", "siedem", "osiem", "dziewięć", "dziesięć", "jedenaście", "dwanaście", "trzynaście", "czternaście", "piętnaście", "szesnaście", "siedemnaście", "osiemnaście", "dziewiętnaście"];
const TENS = ["", "", "dwadzieścia", "trzydzieści", "czterdzieści", "pięćdziesiąt"];
const num = (n, fem) => {
  if (fem && n === 2) return "dwie";
  if (n < 20) return NUM[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? " " + num(n % 10, fem) : "");
};
const ORD = ["", "Pierwszy", "Drugi", "Trzeci", "Czwarty", "Piąty"];
// 2-4 (ale nie 12-14) -> mianownik mnogi, reszta -> dopełniacz mnogi
const few = (n) => n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);

/** "godzinę i dwadzieścia minut", "dwie godziny", "pięćdziesiąt trzy minuty", "krócej niż minutę". */
export function spokenDuration(ms) {
  const total = Math.round(ms / 60000), h = Math.floor(total / 60), m = total % 60;
  const hp = h === 0 ? "" : h === 1 ? "godzinę" : h < 12 ? num(h, true) + (few(h) ? " godziny" : " godzin") : h + " godzin";
  const mp = m === 0 ? "" : m === 1 ? "minutę" : num(m, true) + (few(m) ? " minuty" : " minut");
  return hp && mp ? hp + " i " + mp : hp || mp || "krócej niż minutę";
}

const gamesTotal = (sets) => (sets || []).reduce((n, x) => {
  const m = /^(\d+)-(\d+)/.exec(String(x));
  return m ? n + Number(m[1]) + Number(m[2]) : n;
}, 0);
const pts = (d) => (Array.isArray(d?.pts) ? d.pts[0] + d.pts[1] : null);

// Podsumowanie na koniec: zwycięzca (forma bezrodzajowa, bo płci z imienia nie zgadujemy), gemy w setach
// z perspektywy zwycięzcy i czas meczu (dur przychodzi w ostatniej migawce).
function finalSummary(cur, n1, n2) {
  const w1 = cur.matchWinner === "team1", name = w1 ? n1 : n2;
  const out = ["Gem, set i mecz!", "Mecz " + (/ i /.test(name) ? "wygrywają " : "wygrywa ") + name + "."];
  (cur.sets || []).forEach((x, i) => {
    const m = /^(\d+)-(\d+)/.exec(String(x));
    if (m && ORD[i + 1] && +m[1] + +m[2] > 0) { const [a, b] = w1 ? [m[1], m[2]] : [m[2], m[1]]; out.push(ORD[i + 1] + " set: " + (NUM[a] ?? a) + " " + (NUM[b] ?? b) + "."); }
  });
  if (cur.dur != null) out.push("Mecz trwał " + spokenDuration(cur.dur) + ".");
  return out;
}

// Stan komentatora między migawkami: serie i ostatnio użyte warianty (żeby się nie powtarzały).
export function newState(rnd = Math.random) {
  return { rnd, last: {}, pt: { who: null, n: 0 }, gem: { who: null, n: 0 }, df: { who: null, n: 0 } };
}

// Losowy wariant, nigdy ten sam dwa razy z rzędu dla danego rodzaju komunikatu.
function pick(st, key, variants) {
  if (variants.length === 1) return variants[0];
  const last = st.last[key];
  let i = Math.floor(st.rnd() * (variants.length - (last == null ? 0 : 1)));
  if (last != null && i >= last) i++;
  st.last[key] = i;
  return variants[i];
}
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const say = (st, key, variants, o) => fill(pick(st, key, variants), o);

const setDone = (x) => {
  const m = /^(\d+)-(\d+)/.exec(String(x));
  if (!m) return false;
  const hi = Math.max(+m[1], +m[2]), d = Math.abs(m[1] - m[2]);
  return (hi >= 6 && d >= 2) || hi >= 7;
};
const streak = (r, who) => { r.n = r.who === who ? r.n + 1 : 1; r.who = who; return r.n; };

/** Tekst do przeczytania po nowym punkcie albo null (pierwsza migawka, brak nowego punktu, nieznany zwycięzca).
 *  st: stan z newState(), zmieniany przy każdej migawce, także gdy komentator jest wyciszony. */
export function commentaryFor(prev, cur, st = newState()) {
  if (!prev || !cur || cur.v < 2) return null;
  const pp = pts(prev), cp = pts(cur);
  if (pp == null || cp == null || cp <= pp) return null;
  const d1 = cur.pts[0] - prev.pts[0], d2 = cur.pts[1] - prev.pts[1];
  if ((d1 > 0) === (d2 > 0)) { st.pt = { who: null, n: 0 }; st.gem = { who: null, n: 0 }; st.df = { who: null, n: 0 }; return null; } // pominięte migawki: nie zgadujemy
  const [n1, n2] = speakNames(cur.t1, cur.t2);
  const wt = d1 > 0 ? "team1" : "team2";
  const winner = wt === "team1" ? n1 : n2;
  const nm = (t) => (t === "team2" ? n2 : n1);
  const server = prev.server, sName = nm(server);
  const out = [];

  const dfNow = cur.df != null && cur.df !== prev.df;
  const dfRun = dfNow ? streak(st.df, server) : (st.df = { who: null, n: 0 }).n;
  if (dfNow) out.push(say(st, "df", ["Podwójny błąd: {s}.", "{s} popełnia podwójny błąd.", "Podwójny błąd serwisowy: {s}."], { s: sName }));
  if (cur.matchWinner) return [...out, ...finalSummary(cur, n1, n2)].join(" ");

  const changed = cur.sets.findIndex((x, i) => x !== prev.sets[i]);
  const gemEnded = gamesTotal(cur.sets) > gamesTotal(prev.sets);
  const setEnded = gemEnded && changed >= 0 && setDone(cur.sets[changed]) && !setDone(prev.sets[changed]);
  const ptRun = streak(st.pt, wt);
  const gemRun = gemEnded ? streak(st.gem, wt) : st.gem.n;
  const extras = [];

  if (gemEnded) {
    out.push(setEnded
      ? say(st, "set", ["Set: {w}.", "{w} wygrywa seta.", "Seta zgarnia {w}."], { w: winner })
      : say(st, "gem", ["Gem: {w}.", "{w} wygrywa gema.", "Gema bierze {w}."], { w: winner }));
  } else {
    out.push(say(st, "pt", ["Punkt: {w}.", "{w} zdobywa punkt.", "Punkt wygrywa {w}."], { w: winner }));
    if (cur.ss === "deuce") out.push(say(st, "deuce", ["Równowaga.", "Jest równowaga."], {}));
    else if (cur.ss === "advantage") out.push(say(st, "adv", ["Przewaga: {a}.", "Przewagę ma {a}."], { a: nm(cur.sw) }));
    else if (cur.gameA != null && cur.gameB != null) out.push((GAME[cur.gameA] ?? cur.gameA) + " " + (GAME[cur.gameB] ?? cur.gameB) + ".");
  }

  // Jedna uwaga naraz, od najciekawszej: obroniony break point, podwójne błędy, seria gemów, seria punktów.
  if (prev.ss === "breakpoint" && wt === server) extras.push(say(st, "saved", ["Break point obroniony przez: {s}!", "{s} broni break pointa.", "Obroniona piłka na przełamanie: {s}!"], { s: sName }));
  if (dfNow) {
    const total = cur[server === "team2" ? "st2" : "st1"]?.doubleFaults;
    if (dfRun >= 3) extras.push(say(st, "dfrun3", ["{s} znowu podwójnie błądzi, to już kolejny z rzędu!", "Kolejny podwójny błąd z rzędu: {s}. Serwis się sypie."], { s: sName }));
    else if (dfRun === 2) extras.push(say(st, "dfrun2", ["Dwa podwójne błędy z rzędu: {s}.", "{s} po raz drugi z rzędu psuje oba serwisy."], { s: sName }));
    else if ([3, 5, 8, 10, 15].includes(total)) extras.push(say(st, "dftot", ["{s} ma już {n} w tym meczu.", "To już {n} {s}."], { s: sName, n: num(total) + (few(total) ? " podwójne błędy" : " podwójnych błędów") }));
  }
  if (gemEnded && gemRun >= 3) extras.push(say(st, "gemrun", ["{w} wygrywa już {g} z rzędu.", "Seria {g} z rzędu: {w}!", "{w} jest na fali: {g} z rzędu."], { w: winner, g: num(gemRun) + (few(gemRun) ? " gemy" : " gemów") }));
  if (ptRun >= 3 && ptRun % 2 === 1) extras.push(say(st, "ptrun", ["{w} zdobywa {p} z rzędu.", "Seria {p} z rzędu: {w}.", "{w} nie oddaje punktu: {p} z rzędu."], { w: winner, p: num(ptRun) + (few(ptRun) ? " punkty" : " punktów") }));
  if (extras.length) out.push(extras[0]);

  if (cur.ss === "matchpoint") out.push(say(st, "mp", ["Piłka meczowa!", "Mamy piłkę meczową!"], {}));
  else if (cur.ss === "setpoint") out.push(say(st, "sp", ["Piłka setowa!", "Jest piłka setowa!"], {}));
  else if (cur.ss === "breakpoint") out.push(say(st, "bp", ["Break point: {r}!", "Piłka na przełamanie: {r}!"], { r: nm(server === "team1" ? "team2" : "team1") }));
  return out.join(" ");
}

// Stała kolejność preferencji, niezależna od przeglądarki widza: najpierw żeńskie polskie głosy
// (Edge: Zofia Online Natural, Safari/iOS: Zosia, Windows: Paulina, Chrome: Google polski), potem
// dowolny nie-męski pl-PL, na końcu dowolny pl-PL. Parametry brzmienia są te same dla każdego głosu.
const PREFERRED = [/zofia.*natural|natural.*zofia/i, /zofia/i, /zosia/i, /paulina/i, /google.*polski|polski.*google/i, /agnieszka|ewa|female|kobiec/i];
const MALE = /adam|marek|jakub|krzysztof|male|męsk/i;
export function pickVoice(voices) {
  const pl = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("pl"));
  for (const re of PREFERRED) { const v = pl.find((x) => re.test(x.name)); if (v) return v; }
  return pl.find((v) => !MALE.test(v.name)) || pl[0] || null;
}

export function speak(text) {
  const S = window.speechSynthesis;
  if (!S || !text) return;
  const u = new SpeechSynthesisUtterance(text), v = pickVoice(S.getVoices());
  if (v) u.voice = v;
  u.lang = v ? v.lang : "pl-PL";
  u.rate = 1.12; u.pitch = 1.1; u.volume = 1;
  S.cancel(); // nowy punkt przerywa spóźniony poprzedni komunikat
  S.speak(u);
}
