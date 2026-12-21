// Tennis Tracker v0.1.0
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";
import RemoteGate from "./RemoteGate.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary><RemoteGate><App /></RemoteGate></ErrorBoundary>
  </StrictMode>
);
