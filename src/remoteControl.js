// Zdalna kontrola dostępu: aplikacja przy starcie czyta z Firebase (Realtime Database)
// węzeł `control` i blokuje się, gdy właściciel tak zdecyduje. Tylko w aplikacji na Androidzie.
// Dane w bazie: { enabled: false } | { minVersion: 84 } | { blocked: { "<ID urządzenia>": true } }
import { FIREBASE_CONFIG } from "./matchtracker/liveSync.js";
import { isNative } from "./updater.js";
import { listMatches } from "./matchtracker/storage.js";
import { registerPlugin } from "@capacitor/core";

const CACHE_KEY = "atz_remote_control";
const REPORT_KEY = "atz_remote_report";
const ID_KEY = "atz_device_id";
export const OFFLINE_GRACE_MS = 14 * 24 * 3600 * 1000; // tyle dni wolno działać bez udanego sprawdzenia

// Krótki ID (8 znaków), który użytkownik podaje właścicielowi, żeby ten mógł go zablokować.
export function getDeviceId() {
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id) { id = crypto.randomUUID().replace(/-/g, "").slice(0, 8); localStorage.setItem(ID_KEY, id); }
    return id;
  } catch { return "unknown"; }
}

// Zwraca null (wolno) albo powód blokady: "off" | "blocked" | "old" | "offline".
export function evaluate(ctrl, { versionCode, deviceId, now, checkedAt }) {
  if (now - checkedAt > OFFLINE_GRACE_MS) return "offline";
  if (!ctrl) return null;
  if (ctrl.enabled === false) return "off";
  if (ctrl.blocked?.[deviceId]) return "blocked";
  if (typeof ctrl.minVersion === "number" && versionCode < ctrl.minVersion) return "old";
  return null;
}

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || null; } catch { return null; }
}

// Ostatni znany stan (bez sieci) — pozwala zablokować aplikację od razu po uruchomieniu.
export async function cachedAccess() {
  if (!isNative()) return null;
  const c = readCache();
  if (!c) return null;
  return evaluate(c.ctrl, { versionCode: await versionCode(), deviceId: getDeviceId(), now: Date.now(), checkedAt: c.ts });
}

async function versionCode() {
  return (await registerPlugin("Updater").getVersionCode()).versionCode;
}

// Zgłasza autorowi ID urządzenia i nazwiska zawodników (bez wyników), żeby wiedział, kto używa
// aplikacji. Wysyła tylko, gdy lista się zmieniła albo minęła doba.
async function reportUsage(code, now) {
  const names = [...new Set(listMatches().flatMap((m) => [...(m.team1?.names || []), ...(m.team2?.names || [])])
    .map((n) => String(n).trim().slice(0, 60)).filter(Boolean))].sort().slice(0, 30);
  const key = names.join("|");
  let last; try { last = JSON.parse(localStorage.getItem(REPORT_KEY)); } catch {}
  if (last && last.key === key && now - last.ts < 24 * 3600 * 1000) return;
  const res = await fetch(`${FIREBASE_CONFIG.databaseURL}/devices/${getDeviceId()}.json`, {
    method: "PUT", body: JSON.stringify({ names, v: code, seen: now }), signal: AbortSignal.timeout(8000),
  });
  if (res.ok) localStorage.setItem(REPORT_KEY, JSON.stringify({ key, ts: now }));
}

export async function checkAccess() {
  if (!isNative()) return null;
  const now = Date.now();
  let cache = readCache() || { ctrl: null, ts: now }; // pierwszy start: karencja liczy się od teraz
  try {
    const res = await fetch(`${FIREBASE_CONFIG.databaseURL}/control.json`, { signal: AbortSignal.timeout(8000) });
    if (res.ok) cache = { ctrl: await res.json(), ts: now };
  } catch { /* brak sieci: zostaje ostatni znany stan */ }
  await reportUsage(await versionCode(), now).catch(() => {});
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch {}
  return evaluate(cache.ctrl, { versionCode: await versionCode(), deviceId: getDeviceId(), now, checkedAt: cache.ts });
}
