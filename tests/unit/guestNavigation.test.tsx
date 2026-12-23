import React from "react";
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { Header } from "../../src/components/Header";
import { MobileBottomNav } from "../../src/components/MobileBottomNav";
import { LanguageProvider } from "../../src/i18n";
import type { ActiveTab } from "../../src/types";

const noop = () => {};
const pages: ActiveTab[] = ["today", "timeline", "type_analysis"];
const labels = {
  ar: { today: "اليوم", timeline: "اليوميات", type_analysis: "اكتشافاتك", export: "تصدير بياناتي" },
  en: { today: "Today", timeline: "Journal", type_analysis: "Discoveries", export: "Export my data" },
};
const ids = { today: "today-nav", timeline: "moments-nav", type_analysis: "discoveries-nav" };

describe("meal-first guest navigation", () => {
  for (const language of ["ar", "en"] as const) {
    for (const activeTab of pages) {
      it(`exposes all destinations and only the active one in ${language}: ${activeTab}`, () => {
        (globalThis as any).localStorage = { getItem: (key: string) => key === "rhythm_ui_language_v2" ? language : null, setItem: noop };
        const surfaces = [
          ["desktop", <Header selectionOnly activeTab={activeTab} setActiveTab={noop} onOpenAddModal={noop} />],
          ["mobile", <MobileBottomNav selectionOnly activeTab={activeTab} setActiveTab={noop} onCapture={noop} favoriteCount={0} />],
        ] as const;
        for (const [surface, element] of surfaces) {
          const html = renderToString(<LanguageProvider>{element}</LanguageProvider>);
          expect(html.match(/aria-current="page"/g)).toHaveLength(1);
          for (const page of pages as (keyof typeof ids)[]) {
            const button = html.match(new RegExp(`<button[^>]*data-testid="${surface}-${ids[page]}"[^>]*>[\\s\\S]*?</button>`))?.[0];
            expect(button).toBeTruthy();
            expect(button).toContain(labels[language][page]);
            expect(button?.includes('aria-current="page"')).toBe(page === activeTab);
          }
          expect(html).toContain(labels[language].export);
          expect(html).toContain(surface === "desktop" ? "desktop-capture-button" : "primary-capture-button");
          expect(html).not.toContain("coach-nav");
          expect(html).not.toContain("profile-nav");
        }
      });
    }
  }
});
