// ─────────────────────────────────────────────────────────────────────────────
// Tennis Tracker — synchronizacja wyniku na żywo (Firebase Realtime Database).
//
// Osobny, dedykowany projekt Firebase (tenis-tracker-live) — tylko do
// przekazywania aktualnego wyniku meczu w czasie rzeczywistym pod ścieżką
// liveMatches/{matchId}. Klucz apiKey poniżej jest publiczny z założenia
// (bezpieczeństwo zapewniają reguły dostępu w Realtime Database, nie
// ukrywanie configu) — matchId to losowy UUID, więc ścieżka jest praktycznie
// niezgadywalna nawet przy w pełni otwartym odczycie/zapisie.
// ─────────────────────────────────────────────────────────────────────────────

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDgjd3EhID7KR-krrNNXx3Uv5yny9LkCsE",
  authDomain: "tenis-tracker-live.firebaseapp.com",
  databaseURL: "https://tenis-tracker-live-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "tenis-tracker-live",
  storageBucket: "tenis-tracker-live.firebasestorage.app",
  messagingSenderId: "724796439670",
  appId: "1:724796439670:web:da904995717555fa0ff357",
};

// Firebase ładujemy dopiero przy pierwszym użyciu, żeby nie ciążył na starcie aplikacji.
async function fb() {
  const [{ initializeApp, getApps, getApp }, d] = await Promise.all([import("firebase/app"), import("firebase/database")]);
  const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
  return { ...d, db: d.getDatabase(app) };
}

export function publishLiveScore(matchId, data) {
  const payload = { ...data, updatedAt: Date.now() };
  fb().then(({ db, ref, set }) => set(ref(db, `liveMatches/${matchId}`), payload)).catch(() => {});
}

export function clearLiveScore(matchId) {
  fb().then(({ db, ref, remove }) => remove(ref(db, `liveMatches/${matchId}`))).catch(() => {});
}
