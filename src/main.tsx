import React, { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import App from "./App.tsx";
import { CaryAccountGate } from "./components/CaryAccountGate";
import { MomentOnboarding } from "./components/MomentOnboarding";
import { CaryCloudMemorySync } from "./components/CaryCloudMemorySync";
import { LanguageProvider, useLanguage } from "./i18n";
import { initializeScope } from "./auth/journalScope";
import { useLocalNow } from "./utils/useLocalNow";
import { buildFatalErrorMarkup } from "./utils/fatalUi";
import { renderStartupRecovery } from "./utils/startupRecoveryUi";
import { getUiLanguage, migrateUiLanguage } from "./utils/uiLanguage";
import "./index.css";

function registerOfflineAppShell() {
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/rhythm-offline.js", { updateViaCache: "none" }).catch(() => {
      // The app remains usable online when offline storage is unavailable.
    });
  }
}

const rootElement = document.getElementById("root");

let fatal = false;
let reactRoot: Root | null = null;

function showTerminalUi(render: (host: HTMLElement) => void) {
  if (!rootElement || fatal) return;
  fatal = true;
  // The app root may already belong to React, or a render may be queued.
  // Conceal it immediately, but never replace React-owned children manually.
  rootElement.hidden = true;
  rootElement.inert = true;
  rootElement.setAttribute("aria-hidden", "true");
  const host = document.createElement("div");
  host.id = "rhythm-fatal";
  render(host);
  rootElement.after(host);
  // A boundary can report during React's commit; unmount after that stack.
  queueMicrotask(() => {
    const mounted = reactRoot;
    reactRoot = null;
    mounted?.unmount();
  });
}
function showFatalError(_error: unknown) {
  showTerminalUi(host => { host.innerHTML = buildFatalErrorMarkup(getUiLanguage()); });
}
window.addEventListener("error", (event) =>
  showFatalError(event.error || event.message),
);
window.addEventListener("unhandledrejection", (event) =>
  showFatalError(event.reason),
);
class RuntimeErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { error: unknown | null }
> {
  state = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  componentDidCatch(error: unknown) {
    showFatalError(error);
  }
  render() {
    // All fatal failures have one owner; a boundary must not render a second
    // alert into the app root while an error event is already showing one.
    if (this.state.error) return null;
    return (this as any).props.children;
  }
}

const AccountButton: React.FC<{
  accessMode: "guest" | "account";
  session: any;
  openAccount: () => void;
}> = ({ accessMode, session, openAccount }) => {
  const { language } = useLanguage();
  return (
    <button
      type="button"
      onClick={openAccount}
      className={`fixed z-40 top-3 end-3 md:top-auto md:end-5 md:bottom-5 rounded-full border border-[#E5D6CB] bg-white/95 backdrop-blur-xl px-3.5 py-2 shadow-[0_8px_24px_rgba(72,49,38,.14)] text-[11px] font-bold text-[#5F4538] ${accessMode === "account" ? "max-md:max-w-[calc(100vw_-_12rem)] max-md:truncate" : ""}`}
      title={accessMode === "account" ? session?.user.email : undefined}
      aria-label={language === "ar" ? "فتح الحساب" : "Open account"}
    >
      {accessMode === "account"
        ? session?.user.email || (language === "ar" ? "حسابي" : "My account")
        : language === "ar"
          ? "ضيف · تسجيل الدخول"
          : "Guest · Sign in"}
    </button>
  );
};

const ReactiveApp: React.FC<React.ComponentProps<typeof App>> = (props) => {
  useLocalNow(props.scope?.mode !== "account");
  return <App {...props} />;
};

const OfflineAppShell = () => {
  React.useEffect(registerOfflineAppShell, []);
  return null;
};

if (!rootElement) throw new Error("Root element #root is missing");
migrateUiLanguage();
initializeScope(() => !fatal).then(initialScope => {
if (fatal) return;
reactRoot = createRoot(rootElement);
reactRoot.render(
  <StrictMode>
    <OfflineAppShell />
    <RuntimeErrorBoundary>
      <LanguageProvider>
        <CaryAccountGate initialScope={initialScope}>
          {({ accessMode, session, scope, openAccount, mealFirst, openFirstMeal, consumeFirstMeal }) => (
            <MomentOnboarding skip={mealFirst}>
              <CaryCloudMemorySync
                session={accessMode === "account" ? session : null} scope={scope}
              />
              <ReactiveApp key={scope.generation} scope={scope} mealFirst={mealFirst} openFirstMeal={openFirstMeal} consumeFirstMeal={consumeFirstMeal} />
              <AccountButton
                accessMode={accessMode}
                session={session}
                openAccount={openAccount}
              />
            </MomentOnboarding>
          )}
        </CaryAccountGate>
      </LanguageProvider>
    </RuntimeErrorBoundary>
  </StrictMode>,
);
}, error => {
  // The startup gate failed before React mounted. Keep storage fail-closed and
  // use the same terminal owner as runtime failures; never launch providers.
  showTerminalUi(host => renderStartupRecovery(host, getUiLanguage(), error));
}).catch(showFatalError);
