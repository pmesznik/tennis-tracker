// Komentator głosowy widoku na żywo: czysta logika komunikatów (testowana w tests/commentator.test.js)
// i odczyt przez Web Speech API. Język wynika z systemu widza: polski tylko gdy system jest po polsku,
// w każdym innym przypadku angielski. Po polsku imion nie odmieniamy ("Punkt: Iga"), więc mianownik.

/** "pl" gdy pierwszy język przeglądarki/systemu widza jest polski, inaczej zawsze "en". */
export function viewerLang(nav = typeof navigator !== "undefined" ? navigator : {}) {
  const l = String((nav.languages && nav.languages[0]) || nav.language || "").toLowerCase();
  return l.startsWith("pl") ? "pl" : "en";
}

// ---------- liczebniki ----------
const PL_NUM = ["zero", "jeden", "dwa", "trzy", "cztery", "pięć", "sześć", "siedem", "osiem", "dziewięć", "dziesięć", "jedenaście", "dwanaście", "trzynaście", "czternaście", "piętnaście", "szesnaście", "siedemnaście", "osiemnaście", "dziewiętnaście"];
// dopełniacz: "pięć do trzech"
const PL_GEN = ["zera", "jednego", "dwóch", "trzech", "czterech", "pięciu", "sześciu", "siedmiu", "ośmiu", "dziewięciu", "dziesięciu", "jedenastu", "dwunastu", "trzynastu", "czternastu", "piętnastu", "szesnastu", "siedemnastu", "osiemnastu", "dziewiętnastu"];
const PL_TENS = ["", "", "dwadzieścia", "trzydzieści", "czterdzieści", "pięćdziesiąt"];
const PL_TENS_GEN = ["", "", "dwudziestu", "trzydziestu", "czterdziestu", "pięćdziesięciu"];
const plGen = (n) => (n < 20 ? PL_GEN[n] : PL_TENS_GEN[Math.floor(n / 10)] + (n % 10 ? " " + (n % 10 === 1 ? "jeden" : PL_GEN[n % 10]) : ""));
const plNum = (n, fem) => {
  if (fem && n === 2) return "dwie";
  if (n < 20) return PL_NUM[n];
  return PL_TENS[Math.floor(n / 10)] + (n % 10 ? " " + plNum(n % 10, fem) : "");
};
// 2-4 (ale nie 12-14) -> mianownik mnogi, reszta -> dopełniacz mnogi
const few = (n) => n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);

const EN_NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty"];
const enNum = (n) => (n < 20 ? EN_NUM[n] : EN_TENS[Math.floor(n / 10)] + (n % 10 ? " " + EN_NUM[n % 10] : ""));

// ---------- teksty: po jednym pakiecie na język; tablice to warianty losowane bez powtórzeń ----------
const PL = {
  and: " i ", anon: ["Gracz 1", "Gracz 2"], voice: "pl-PL",
  game: { 0: "zero", 15: "piętnaście", 30: "trzydzieści", 40: "czterdzieści" },
  ord: ["", "Pierwszy", "Drugi", "Trzeci", "Czwarty", "Piąty"],
  num: (n) => plNum(n), numTo: plGen,
  gems: (n) => plNum(n) + (few(n) ? " gemy" : " gemów"),
  points: (n) => plNum(n) + (few(n) ? " punkty" : " punktów"),
  dfs: (n) => plNum(n) + (few(n) ? " podwójne błędy" : " podwójnych błędów"),
  dur(ms) {
    const total = Math.round(ms / 60000), h = Math.floor(total / 60), m = total % 60;
    const hp = h === 0 ? "" : h === 1 ? "godzinę" : h < 12 ? plNum(h, true) + (few(h) ? " godziny" : " godzin") : h + " godzin";
    const mp = m === 0 ? "" : m === 1 ? "minutę" : plNum(m, true) + (few(m) ? " minuty" : " minut");
    return hp && mp ? hp + " i " + mp : hp || mp || "krócej niż minutę";
  },
  pt: ["Punkt: {w}.", "{w} zdobywa punkt.", "Punkt wygrywa {w}."],
  gem: ["Gem: {w}.", "{w} wygrywa gema.", "Gema bierze {w}."],
  set: ["Set: {w}.", "{w} wygrywa seta.", "Seta zgarnia {w}."],
  fault1: ["Błąd pierwszego serwisu: {s}. Drugi serwis.", "{s} myli się pierwszym serwisem. Drugi serwis.", "Pierwszy serwis w siatce lub w aut: {s}. Teraz drugi serwis."],
  df: ["Drugi serwis też błędny. Podwójny błąd: {s}.", "Podwójny błąd serwisowy! {s} myli się dwa razy.", "{s}: błąd drugiego serwisu, to podwójny błąd."],
  deuce: ["Równowaga.", "Jest równowaga."],
  adv: ["Przewaga: {a}.", "Przewagę ma {a}."],
  saved: ["{s} broni break pointa!", "Break point obroniony, {s} wychodzi z opresji!", "Obroniona piłka na przełamanie: {s}!"],
  dfrun3: ["{s} znowu podwójnie błądzi, to już kolejny z rzędu!", "Kolejny podwójny błąd z rzędu: {s}. Serwis się sypie."],
  dfrun2: ["Dwa podwójne błędy z rzędu: {s}.", "{s} po raz drugi z rzędu psuje oba serwisy."],
  dftot: ["{s} ma już {n} w tym meczu.", "{s}: już {n} w tym meczu."],
  gemrun: ["{w} wygrywa już {g} z rzędu.", "Już {g} z rzędu: {w}!", "{w} jest na fali: {g} z rzędu."],
  ptrun: ["{w} zdobywa {p} z rzędu.", "Już {p} z rzędu: {w}.", "{w} nie oddaje punktu: {p} z rzędu."],
  mp: ["Piłka meczowa!", "Mamy piłkę meczową!"], mpn: ["Piłka meczowa: {n}!", "{n} ma piłkę meczową!"],
  sp: ["Piłka setowa!", "Jest piłka setowa!"], spn: ["Piłka setowa: {n}!", "{n} ma piłkę setową!"],
  bp: ["{r} ma break pointa!", "{r} ma szansę na przełamanie!"],
  setBreak: ["Przerwa między setami.", "Krótka przerwa po secie."], over: "Koniec meczu.",
  tb: ["Tie-break!", "Będzie tie-break."], chg: ["Zmiana stron.", "Zawodnicy zmieniają strony."],
  lead: "{l} prowadzi {a} {b}.", tie: "{a} {a}.", tbLead: "{l} prowadzi {a} do {b}.", tbTie: "Po {a}.", gLead: "{l} prowadzi {a} {b} w gemach.", gTie: "{a} {a} w gemach.", sLead: "{l} prowadzi {a} {b} w setach.", sTie: "{a} {a} w setach.", serves: "Serwuje {s}.", setSc: "{a} {b}.",
  start: ["Mecz rozpoczyna {w}.", "Zaczynamy! Pierwszy serwis: {w}.", "Pierwszy serwis należy do: {w}."], startPl: ["Mecz rozpoczynają {w}.", "Zaczynamy! Pierwszy serwis: {w}.", "Pierwszy serwis należy do: {w}."],
  fin: "Gem, set i mecz!", win: "Mecz wygrywa {w}.", winPl: "Mecz wygrywają {w}.",
  setLine: "{o} set: {a} {b}.", stbLine: "Super tie-break: {a} do {b}.", took: "Mecz trwał {d}.",
};
const EN = {
  and: " and ", anon: ["Player 1", "Player 2"], voice: "en-US",
  game: { 0: "love", 15: "fifteen", 30: "thirty", 40: "forty" },
  ord: ["", "First", "Second", "Third", "Fourth", "Fifth"],
  num: enNum, numTo: enNum,
  gems: (n) => enNum(n) + " games",
  points: (n) => enNum(n) + " points",
  dfs: (n) => enNum(n) + " double faults",
  dur(ms) {
    const total = Math.round(ms / 60000), h = Math.floor(total / 60), m = total % 60;
    const hp = h === 0 ? "" : enNum(h) + (h === 1 ? " hour" : " hours");
    const mp = m === 0 ? "" : enNum(m) + (m === 1 ? " minute" : " minutes");
    return hp && mp ? hp + " and " + mp : hp || mp || "less than a minute";
  },
  pt: ["Point, {w}.", "{w} takes the point.", "Point to {w}."],
  gem: ["Game, {w}.", "{w} wins the game.", "{w} takes the game."],
  set: ["Set, {w}.", "{w} wins the set.", "{w} takes the set!"],
  fault1: ["First serve fault, {s}. Second serve.", "{s} misses the first serve. Second serve now.", "First serve is out: {s}. Second serve."],
  df: ["Second serve missed too. Double fault, {s}.", "Double fault! {s} misses both serves.", "{s}: second serve fault, that's a double fault."],
  deuce: ["Deuce.", "We're at deuce."],
  adv: ["Advantage, {a}.", "{a} has the advantage."],
  saved: ["Break point saved by {s}!", "{s} saves the break point.", "{s} holds off the break point!"],
  dfrun3: ["{s} double faults again, that's a run of them!", "Another double fault in a row from {s}. The serve is falling apart."],
  dfrun2: ["Two double faults in a row from {s}.", "{s} misses both serves for the second time running."],
  dftot: ["{s} has {n} in this match.", "That's already {n} for {s}."],
  gemrun: ["{w} has won {g} in a row.", "A run of {g}: {w}!", "{w} is on a roll: {g} in a row."],
  ptrun: ["{w} wins {p} in a row.", "A run of {p}: {w}.", "{w} isn't giving up a point: {p} in a row."],
  mp: ["Match point!", "We have match point!"], mpn: ["Match point for {n}!", "{n} has match point!"],
  sp: ["Set point!", "We have set point!"], spn: ["Set point for {n}!", "{n} has set point!"],
  bp: ["Break point for {r}!", "{r} has a break point!"],
  setBreak: ["Set break.", "A short break between sets."], over: "The match is over.",
  tb: ["Tiebreak!", "We're going to a tiebreak."], chg: ["Change of ends.", "Players change ends."],
  lead: "{l} leads {a} {b}.", tie: "{a} all.", tbLead: "{l} leads {a} to {b}.", tbTie: "{a} all.", gLead: "{l} leads {a} {b} in games.", gTie: "{a} all in games.", sLead: "{l} leads {a} {b} in sets.", sTie: "{a} all in sets.", serves: "{s} to serve.", setSc: "{a} {b}.",
  start: ["{w} serves first.", "Here we go! {w} to serve.", "The match begins, {w} on serve."], startPl: ["{w} serve first.", "Here we go! {w} to serve.", "The match begins, {w} on serve."],
  fin: "Game, set and match!", win: "{w} wins the match.", winPl: "{w} win the match.",
  setLine: "{o} set: {a} {b}.", stbLine: "Super tiebreak: {a} to {b}.", took: "The match lasted {d}.",
};
const PACK = { pl: PL, en: EN };

// W deblu błąd serwisu popełnia jeden zawodnik (sn z migawki), nie para; gdy partnerzy mają to samo imię, mówimy pełnym.
function serverSpoken(snap, team, teamName) {
  const sn = snap.sn, mates = ((team === "team2" ? snap.t2 : snap.t1) || []).filter(Boolean);
  if (!sn || !mates.includes(sn)) return teamName;
  const f = (x) => first(x).toLowerCase();
  return mates.filter((m) => f(m) === f(sn)).length > 1 ? sn : first(sn);
}

const first = (n) => String(n).trim().split(/\s+/)[0];

// Samo imię; imię i nazwisko tylko gdy obie strony mają takie samo imię (też w deblu: "A i B").
export function speakNames(t1, t2, lang = "pl") {
  const P = PACK[lang];
  const short = (a) => (a || []).filter(Boolean).map(first).join(P.and);
  const full = (a) => (a || []).filter(Boolean).join(P.and);
  const s = [short(t1), short(t2)];
  if (s[0].toLowerCase() === s[1].toLowerCase()) return [full(t1) || P.anon[0], full(t2) || P.anon[1]];
  return [s[0] || P.anon[0], s[1] || P.anon[1]];
}

/** "godzinę i dwadzieścia minut", "dwie godziny", "pięćdziesiąt trzy minuty", "krócej niż minutę". */
export function spokenDuration(ms, lang = "pl") {
  return PACK[lang].dur(ms);
}

const gamesTotal = (sets) => (sets || []).reduce((n, x) => {
  const m = /^(\d+)-(\d+)/.exec(String(x));
  return m ? n + Number(m[1]) + Number(m[2]) : n;
}, 0);
const pts = (d) => (Array.isArray(d?.pts) ? d.pts[0] + d.pts[1] : null);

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
const say = (st, P, key, o) => fill(pick(st, key, P[key]), o || {});

// Wynik z imieniem prowadzącego (kto ma więcej, mówi się pierwszy), przy remisie bez imienia.
const cap = (t) => t[0].toUpperCase() + t.slice(1);
// kind: "" punkty, "g" gemy, "s" sety.
function lead(P, a, b, n1, n2, kind) {
  // Tie-break poznajemy po punktach spoza 0/15/30/40. Samo "pięć trzy" brzmi jak ułamek, stąd "pięć do trzech".
  const tb = !kind && !(a in P.game && b in P.game);
  const T = { "": tb ? [P.tbLead, P.tbTie] : [P.lead, P.tie], g: [P.gLead, P.gTie], s: [P.sLead, P.sTie] }[kind];
  const spell = (v, f) => (Number.isInteger(+v) && +v < 60 ? f(+v) : v); // cyfry głos źle odmienia
  const w = (v) => (tb ? null : P.game[v]) ?? spell(v, P.num), to = tb ? (v) => spell(v, P.numTo) : w;
  const x = +a, y = +b;
  if (Number.isNaN(x) || Number.isNaN(y)) return ""; // np. "Ad": opisuje to osobny komunikat przewagi
  if (x === y) return cap(fill(T[1], { a: w(a) }));
  return fill(T[0], x > y ? { l: n1, a: w(a), b: to(b) } : { l: n2, a: w(b), b: to(a) });
}

const setDone = (x) => {
  const m = /^(\d+)-(\d+)/.exec(String(x));
  if (!m) return false;
  const hi = Math.max(+m[1], +m[2]), d = Math.abs(m[1] - m[2]);
  return (hi >= 6 && d >= 2) || hi >= 7;
};
const streak = (r, who) => { r.n = r.who === who ? r.n + 1 : 1; r.who = who; return r.n; };

// Podsumowanie na koniec: zwycięzca (po polsku forma bezrodzajowa, bo płci z imienia nie zgadujemy),
// gemy w setach z perspektywy zwycięzcy i czas meczu (dur przychodzi w ostatniej migawce).
function finalSummary(cur, n1, n2, P, early) {
  const w1 = cur.matchWinner === "team1", name = w1 ? n1 : n2;
  const plural = ((w1 ? cur.t1 : cur.t2) || []).filter(Boolean).length > 1;
  const num = (x) => (P.num(+x) ?? x);
  const out = [early ? P.over : P.fin, fill(plural ? P.winPl : P.win, { w: name })];
  (cur.sets || []).forEach((x, i) => {
    const stb = /^\[(\d+)-(\d+)\]/.exec(String(x)); // "[10-7]"
    if (stb) {
      const [a, b] = w1 ? [stb[1], stb[2]] : [stb[2], stb[1]];
      out.push(fill(P.stbLine, { a: +a < 60 ? num(a) : a, b: +b < 60 ? P.numTo(+b) : b }));
      return;
    }
    const m = /^(\d+)-(\d+)/.exec(String(x));
    if (m && P.ord[i + 1] && +m[1] + +m[2] > 0) {
      const [a, b] = w1 ? [m[1], m[2]] : [m[2], m[1]];
      out.push(fill(P.setLine, { o: P.ord[i + 1], a: +a < 20 ? num(a) : a, b: +b < 20 ? num(b) : b }));
    }
  });
  if (cur.dur != null) out.push(fill(P.took, { d: P.dur(cur.dur) }));
  return out;
}

// Wygrane sety obu stron (ns = liczba ukończonych; bieżący set jest w sets na końcu).
const setsWon = (d) => (d.sets || []).slice(0, d.ns).reduce(([a, b], x) => {
  const m = /^(\d+)-(\d+)/.exec(String(x));
  return !m ? [a, b] : +m[1] > +m[2] ? [a + 1, b] : [a, b + 1];
}, [0, 0]);

/** Aktualny wynik dla kogoś, kto właśnie włączył komentatora: sety, gemy, punkty i kto serwuje. */
export function currentScore(cur, lang = "pl") {
  if (!cur || cur.v < 2) return "";
  const P = PACK[lang] || EN, [n1, n2] = speakNames(cur.t1, cur.t2, lang), out = [];
  if (cur.matchWinner) return finalSummary(cur, n1, n2, P, true).join(" ");
  if (!pts(cur)) return "";
  if (cur.ns > 0) out.push(lead(P, ...setsWon(cur), n1, n2, "s"));
  const g = /^(\d+)-(\d+)/.exec(String((cur.sets || [])[cur.ns ?? cur.sets.length - 1]));
  if (g && +g[1] + +g[2] > 0) out.push(lead(P, g[1], g[2], n1, n2, "g"));
  if (cur.ss === "deuce") out.push(P.deuce[0]);
  else if (cur.gameA === "Ad" || cur.gameB === "Ad") out.push(fill(P.adv[0], { a: cur.gameA === "Ad" ? n1 : n2 }));
  else if (cur.gameA != null && +cur.gameA + +cur.gameB > 0) out.push(lead(P, cur.gameA, cur.gameB, n1, n2, ""));
  if (cur.server) out.push(fill(P.serves, { s: serverSpoken(cur, cur.server, cur.server === "team2" ? n2 : n1) }));
  return out.filter(Boolean).join(" ");
}

/** Tekst do przeczytania po nowym punkcie albo null (pierwsza migawka, brak nowego punktu, nieznany zwycięzca).
 *  st: stan z newState(), zmieniany przy każdej migawce, także gdy komentator jest wyciszony. */
export function commentaryFor(prev, cur, st = newState(), lang = "pl") {
  if (!prev || !cur || cur.v < 2) return null;
  const P = PACK[lang] || EN;
  // Błąd pierwszego serwisu: migawka z s2 bez nowego punktu (po 2. serwisie punkt kończy się podwójnym błędem).
  if (cur.s2 && !prev.s2 && cur.server && pts(cur) === pts(prev) && !cur.matchWinner) {
    const [n1, n2] = speakNames(cur.t1, cur.t2, lang);
    return say(st, P, "fault1", { s: serverSpoken(cur, cur.server, cur.server === "team2" ? n2 : n1) });
  }
  // Start: serwujący właśnie wybrany (albo zamieniony) przed pierwszym punktem.
  if (cur.server && cur.server !== prev.server && pts(cur) === 0 && !cur.matchWinner) {
    const [n1, n2] = speakNames(cur.t1, cur.t2, lang), t = cur.server === "team2" ? cur.t2 : cur.t1;
    return say(st, P, (t || []).filter(Boolean).length > 1 ? "startPl" : "start", { w: cur.server === "team2" ? n2 : n1 });
  }
  const pp = pts(prev), cp = pts(cur);
  if (pp == null || cp == null) return null;
  if (cp < pp) { st.pt = { who: null, n: 0 }; st.gem = { who: null, n: 0 }; st.df = { who: null, n: 0 }; return null; } // cofnięty punkt: serie liczymy od nowa
  if (cp === pp && cur.matchWinner && !prev.matchWinner) { // mecz zakończony bez punktu (krecz, walkower)
    const [n1, n2] = speakNames(cur.t1, cur.t2, lang);
    return finalSummary(cur, n1, n2, P, true).join(" ");
  }
  if (cp === pp) return null;
  const d1 = cur.pts[0] - prev.pts[0], d2 = cur.pts[1] - prev.pts[1];
  if ((d1 > 0) === (d2 > 0)) { st.pt = { who: null, n: 0 }; st.gem = { who: null, n: 0 }; st.df = { who: null, n: 0 }; return null; } // pominięte migawki: nie zgadujemy
  const [n1, n2] = speakNames(cur.t1, cur.t2, lang);
  const wt = d1 > 0 ? "team1" : "team2";
  const winner = wt === "team1" ? n1 : n2;
  const nm = (t) => (t === "team2" ? n2 : n1);
  const server = prev.server, sName = nm(server);
  const out = [];

  const dfNow = cur.df != null && cur.df !== prev.df;
  const dfRun = dfNow ? streak(st.df, server) : (st.df = { who: null, n: 0 }).n;
  if (dfNow) out.push(say(st, P, "df", { s: serverSpoken(prev, server, sName) }));
  if (cur.matchWinner) return [...out, ...finalSummary(cur, n1, n2, P)].join(" ");

  const changed = cur.sets.findIndex((x, i) => x !== prev.sets[i]);
  const gemEnded = gamesTotal(cur.sets) > gamesTotal(prev.sets);
  // ns (ukończone sety) przesyła aplikacja; dla starszych migawek zgadujemy po wyniku.
  const setEnded = gemEnded && (cur.ns != null && prev.ns != null ? cur.ns > prev.ns : changed >= 0 && setDone(cur.sets[changed]) && !setDone(prev.sets[changed]));
  const ptRun = streak(st.pt, wt);
  const gemRun = gemEnded ? streak(st.gem, wt) : st.gem.n;
  const extras = [];

  if (gemEnded) {
    out.push(say(st, P, setEnded ? "set" : "gem", { w: winner }));
    const m = changed >= 0 ? /^(\d+)-(\d+)/.exec(String(cur.sets[changed])) : null;
    if (m && setEnded) { const [a, b] = wt === "team1" ? [m[1], m[2]] : [m[2], m[1]]; out.push(cap(fill(P.setSc, { a: P.num(+a), b: P.num(+b) }))); }
    else if (m) out.push(lead(P, m[1], m[2], n1, n2, "g"));
    if (setEnded && cur.ns >= 2) out.push(lead(P, ...setsWon(cur), n1, n2, "s")); // po 1. secie to by było powtórzenie
    if (setEnded) out.push(say(st, P, "setBreak")); // aplikacja włącza pauzę po secie, tak jak przy zmianie stron
    else if (cur.ss === "tiebreak") out.push(say(st, P, "tb"));
    else if (cur.ss === "changeover") out.push(say(st, P, "chg"));
  } else {
    out.push(say(st, P, "pt", { w: winner }));
    if (cur.ss === "deuce") out.push(say(st, P, "deuce"));
    else if (cur.ss === "advantage") out.push(say(st, P, "adv", { a: nm(cur.sw) }));
    else if (cur.gameA != null && cur.gameB != null) { const l = lead(P, cur.gameA, cur.gameB, n1, n2, ""); if (l) out.push(l); }
    if (cur.ss === "changeover") out.push(say(st, P, "chg")); // w tie-breaku co 6 punktów
  }

  // Jedna uwaga naraz, od najciekawszej: obroniony break point, podwójne błędy, seria gemów, seria punktów.
  if (prev.ss === "breakpoint" && wt === server) extras.push(say(st, P, "saved", { s: sName }));
  if (dfNow) {
    const total = cur[server === "team2" ? "st2" : "st1"]?.doubleFaults;
    if (dfRun >= 3) extras.push(say(st, P, "dfrun3", { s: sName }));
    else if (dfRun === 2) extras.push(say(st, P, "dfrun2", { s: sName }));
    else if ([3, 5, 8, 10, 15].includes(total)) extras.push(say(st, P, "dftot", { s: sName, n: P.dfs(total) }));
  }
  if (gemEnded && gemRun >= 3) extras.push(say(st, P, "gemrun", { w: winner, g: P.gems(gemRun) }));
  if (ptRun >= 3 && ptRun % 2 === 1) extras.push(say(st, P, "ptrun", { w: winner, p: P.points(ptRun) }));
  if (extras.length) out.push(extras[0]);

  if (cur.ss === "matchpoint" || cur.ss === "setpoint") {
    const k = cur.ss === "matchpoint" ? "mp" : "sp";
    out.push(cur.sw ? say(st, P, k + "n", { n: nm(cur.sw) }) : say(st, P, k)); // imię tylko, gdy aplikacja je przesłała
  }
  else if (cur.ss === "breakpoint") out.push(say(st, P, "bp", { r: nm(server === "team1" ? "team2" : "team1") }));
  return out.join(" ");
}

// Stała kolejność preferencji, niezależna od przeglądarki widza: najpierw żeńskie głosy w ustalonej
// kolejności, potem dowolny nie-męski głos danego języka, na końcu dowolny. Parametry brzmienia są te same.
const PREFERRED = {
  pl: [/zofia.*natural|natural.*zofia/i, /zofia/i, /zosia/i, /paulina/i, /google.*polski|polski.*google/i, /agnieszka|ewa|female|kobiec/i],
  en: [/aria.*natural|jenny.*natural|natural.*(aria|jenny)/i, /aria|jenny/i, /samantha/i, /google (us|uk) english/i, /zira|hazel|susan|karen|moira|tessa|serena|female/i],
};
const MALE = /\b(adam|marek|jakub|krzysztof|david|mark|james|george|daniel|alex|fred|guy|ryan)\b|(?<!fe)male|męsk/i;
export function pickVoice(voices, lang = "pl") {
  const mine = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang));
  for (const re of PREFERRED[lang] || []) { const v = mine.find((x) => re.test(x.name)); if (v) return v; }
  return mine.find((v) => !MALE.test(v.name)) || mine[0] || null;
}

// Kolejka zamiast przerywania: nowy komunikat nie ucina poprzedniego w pół zdania (np. podsumowania meczu).
// Gdy narastają zaległości (szybkie punkty), najstarsze są pomijane, żeby komentarz nie spóźniał się za grą.
// Komunikat jest czytany zdanie po zdaniu, bo Chrome potrafi urwać jedną długą wypowiedź po kilkunastu sekundach.
const queue = [];
let busy = false, gen = 0, current = null; // current: referencja chroni wypowiedź przed odśmieceniem (Chrome gubi wtedy onend)
const MAX_QUEUE = 3;

function utter(text, lang) {
  const S = window.speechSynthesis;
  const u = new SpeechSynthesisUtterance(text), v = pickVoice(S.getVoices(), lang);
  if (v) u.voice = v;
  u.lang = v ? v.lang : PACK[lang].voice;
  u.rate = 1.12; u.pitch = 1.1; u.volume = 1;
  return u;
}

function playNext() {
  if (busy || !queue.length) return;
  const { text, lang } = queue.shift(), parts = text.split(/(?<=[.!?])\s+/).filter(Boolean), my = gen;
  let i = 0;
  busy = true;
  const step = () => {
    if (my !== gen) return; // stopSpeaking() w międzyczasie
    if (i >= parts.length) { busy = false; playNext(); return; }
    const u = current = utter(parts[i++], lang);
    let done = false;
    const next = () => { if (done) return; done = true; clearTimeout(guard); step(); };
    // Przeglądarka czasem nie zgłasza końca zdania; bez tego komentator milczałby do odświeżenia strony.
    const guard = setTimeout(() => { if (my === gen && !done) { done = true; window.speechSynthesis.cancel(); step(); } }, 5000 + u.text.length * 150);
    u.onend = u.onerror = next;
    window.speechSynthesis.speak(u);
  };
  step();
}

export function speak(text, lang = "pl") {
  if (!window.speechSynthesis || !text) return;
  queue.push({ text, lang });
  while (queue.length > MAX_QUEUE) queue.shift();
  playNext();
}

export function stopSpeaking() {
  gen++; busy = false; queue.length = 0;
  window.speechSynthesis?.cancel();
}

/** Napisy przycisku i powitanie, w języku komentatora. */
export const UI = {
  pl: { on: "Komentator: włączony", off: "Komentator: wyłączony", hello: "Komentator włączony." },
  en: { on: "Commentator: on", off: "Commentator: off", hello: "Commentator on." },
};
