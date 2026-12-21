// Nakłada ekran blokady, gdy zdalna kontrola (remoteControl.js) odmawia dostępu.
import { useEffect, useState } from "react";
import { cachedAccess, checkAccess, getDeviceId } from "./remoteControl.js";

const TEXT = {
  off: "Aplikacja została wyłączona przez autora.",
  blocked: "Dostęp do aplikacji został cofnięty.",
  old: "Ta wersja aplikacji jest już nieobsługiwana. Pobierz nową wersję (np. z Google Play).",
  offline: "Nie udało się sprawdzić licencji od dłuższego czasu. Połącz się z internetem i uruchom aplikację ponownie.",
};

export default function RemoteGate({ children }) {
  const [reason, setReason] = useState(null);
  useEffect(() => {
    const run = () => checkAccess().then(setReason).catch(() => {});
    cachedAccess().then(setReason).catch(() => {});
    run();
    const onVis = () => { if (document.visibilityState === "visible") run(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  if (!reason) return children;
  return (
    <div role="alert" style={{ position: "fixed", inset: 0, zIndex: 99999, background: "#0b1f3a", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 32, textAlign: "center", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ fontSize: 20, fontWeight: 700 }}>Tennis Tracker</div>
      <div style={{ fontSize: 16, maxWidth: 420 }}>{TEXT[reason]}</div>
      <div style={{ fontSize: 13, opacity: 0.7 }}>ID urządzenia: {getDeviceId()}</div>
    </div>
  );
}
