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

/** Tekst do przeczytania po nowym punkcie albo null (pierwsza migawka, brak nowego punktu, nieznany zwycięzca). */
export function commentaryFor(prev, cur) {
  if (!prev || !cur || cur.v < 2) return null;
  const pp = pts(prev), cp = pts(cur);
  if (pp == null || cp == null || cp <= pp) return null;
  const d1 = cur.pts[0] - prev.pts[0], d2 = cur.pts[1] - prev.pts[1];
  if ((d1 > 0) === (d2 > 0)) return null; // pominięte migawki: nie zgadujemy
  const [n1, n2] = speakNames(cur.t1, cur.t2);
  const [winner, loser] = d1 > 0 ? [n1, n2] : [n2, n1];
  const out = [];
  if (cur.df != null && cur.df !== prev.df) out.push("Podwójny błąd: " + (prev.server === "team2" ? n2 : n1) + ".");
  if (cur.matchWinner) return [...out, ...finalSummary(cur, n1, n2)].join(" ");
  const gemEnded = gamesTotal(cur.sets) > gamesTotal(prev.sets);
  if (gemEnded) out.push((cur.sets.length > prev.sets.length ? "Set: " : "Gem: ") + winner + ".");
  else {
    out.push("Punkt: " + winner + ".");
    if (cur.ss === "deuce") out.push("Równowaga.");
    else if (cur.ss === "advantage") out.push("Przewaga: " + (cur.sw === "team2" ? n2 : n1) + ".");
    else if (cur.gameA != null && cur.gameB != null) out.push((GAME[cur.gameA] ?? cur.gameA) + " " + (GAME[cur.gameB] ?? cur.gameB) + ".");
  }
  if (cur.ss === "matchpoint") out.push("Piłka meczowa!");
  else if (cur.ss === "setpoint") out.push("Piłka setowa!");
  else if (cur.ss === "breakpoint") out.push("Break point: " + (cur.server === "team1" ? n2 : n1) + "!");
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
