import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Self-hosted fonts — see the comment at the top of index.css for why these
// live here (as plain JS imports) rather than as @import inside that file.
import "@fontsource/archivo/400.css";
import "@fontsource/archivo/500.css";
import "@fontsource/archivo/600.css";
import "@fontsource/archivo/700.css";
import "@fontsource/archivo/800.css";
import "@fontsource/archivo/900.css";
import "@fontsource/archivo-narrow/600.css";
import "@fontsource/archivo-narrow/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import "./index.css";
import App from "./App";
import ErrorBoundary from "@/components/ErrorBoundary";

// Drives the html.using-keyboard focus-ring rule in index.css. Not
// :focus-visible (see the comment there for why that's unreliable in this
// Electron/Chromium build): Tab marks the app as keyboard-navigated, any
// pointer press clears it, so the ring never lingers after a mouse click.
window.addEventListener("keydown", (e) => {
    if (e.key === "Tab") document.documentElement.classList.add("using-keyboard");
});
window.addEventListener("pointerdown", () => {
    document.documentElement.classList.remove("using-keyboard");
});

const rootElement = document.getElementById("root");
if (rootElement) {
    createRoot(rootElement).render(
        <StrictMode>
            <ErrorBoundary>
                <App />
            </ErrorBoundary>
        </StrictMode>
    );
}
