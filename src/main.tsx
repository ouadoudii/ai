import React, { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { CaryAccountGate } from "./components/CaryAccountGate";
import { MomentOnboarding } from "./components/MomentOnboarding";
import { CaryCloudMemorySync } from "./components/CaryCloudMemorySync";
import { LanguageProvider, useLanguage } from "./i18n";
import {
  loadPersistedCheckIns,
  loadPersistedMoments,
  migrateLegacyStorage,
} from "./storageMigration";
import { useLocalNow } from "./utils/useLocalNow";
import {
  ARABIC_FATAL_MESSAGE,
  ARABIC_FATAL_TITLE,
  buildFatalErrorMarkup,
} from "./utils/fatalUi";
import { getUiLanguage, migrateUiLanguage, uiDirection } from "./utils/uiLanguage";
import "./index.css";

function registerOfflineAppShell() {
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/rhythm-offline.js", { updateViaCache: "none" }).catch(() => {
      // The app remains usable online when offline storage is unavailable.
    });
  }
}

const rootElement = document.getElementById("root");

function showFatalError(_error: unknown) {
  if (!rootElement) return;
  rootElement.innerHTML = buildFatalErrorMarkup(getUiLanguage());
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
  render() {
    if (this.state.error) {
      const language = getUiLanguage();
      return (
        <main
          lang={language}
          dir={uiDirection(language)}
          role="alert"
          className="min-h-screen flex items-center justify-center p-6 bg-[#f7f2ea]"
        >
          <section className="max-w-xl w-full bg-white rounded-3xl p-7">
            <h1 className="text-xl font-bold">{language === "en" ? "Rhythm could not open" : ARABIC_FATAL_TITLE}</h1>
            <p className="mt-3 leading-8">{language === "en" ? "Something went wrong. Reload the page and try again." : ARABIC_FATAL_MESSAGE}</p>
          </section>
        </main>
      );
    }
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
      className="fixed z-40 top-3 end-3 md:top-auto md:end-5 md:bottom-5 rounded-full border border-[#E5D6CB] bg-white/95 backdrop-blur-xl px-3.5 py-2 shadow-[0_8px_24px_rgba(72,49,38,.14)] text-[11px] font-bold text-[#5F4538]"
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
  useLocalNow();
  return <App {...props} />;
};

const OfflineAppShell = () => {
  React.useEffect(registerOfflineAppShell, []);
  return null;
};

if (!rootElement) throw new Error("Root element #root is missing");
migrateUiLanguage();
migrateLegacyStorage();
// Normalize the exact values App will hydrate before React renders. This closes the
// gap where a stale/corrupt legacy fallback can survive an already-completed migration.
try {
  localStorage.setItem(
    "nimmapp_moments_v1",
    JSON.stringify(loadPersistedMoments()),
  );
  localStorage.setItem(
    "nimmapp_checkins_v1",
    JSON.stringify(loadPersistedCheckIns()),
  );
} catch {
  // Storage can be unavailable in privacy modes; App already falls back in memory.
}
createRoot(rootElement).render(
  <StrictMode>
    <OfflineAppShell />
    <RuntimeErrorBoundary>
      <LanguageProvider>
        <CaryAccountGate>
          {({ accessMode, session, openAccount, mealFirst, openFirstMeal, consumeFirstMeal }) => (
            <MomentOnboarding skip={mealFirst}>
              <CaryCloudMemorySync
                session={accessMode === "account" ? session : null}
              />
              <ReactiveApp mealFirst={mealFirst} openFirstMeal={openFirstMeal} consumeFirstMeal={consumeFirstMeal} />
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
