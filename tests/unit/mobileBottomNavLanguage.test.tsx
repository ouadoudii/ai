import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { LanguageProvider } from "../../src/i18n";
import { MobileBottomNav } from "../../src/components/MobileBottomNav";
import { PersonalDataExportButton } from "../../src/components/LanguagePicker";

const noop = () => {};

describe("mobile bottom navigation language behavior", () => {
  beforeEach(() => {
    (globalThis as any).localStorage = {
      getItem: (key: string) => (key === "rhythm_language_v1" ? "fr" : null),
      setItem: () => {},
    };
  });

  it("renders the complete mobile navigation in English when French is persisted", () => {
    const html = renderToString(
      <LanguageProvider>
        <MobileBottomNav
          activeTab="today"
          setActiveTab={noop}
          onCapture={noop}
          favoriteCount={0}
        />
      </LanguageProvider>,
    );
    expect(html).toContain("Discoveries");
    expect(html).toContain("My moments");
    expect(html).toContain("Today");
    expect(html).toContain("My data");
    expect(html).not.toContain("اللغة");
    expect(html).not.toContain("Mes moments");
  });

  it("marks only the active mobile destination as the current page for assistive technology", () => {
    const html = renderToString(
      <LanguageProvider>
        <MobileBottomNav
          activeTab="timeline"
          setActiveTab={noop}
          onCapture={noop}
          favoriteCount={0}
        />
      </LanguageProvider>,
    );
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(
      /aria-current="page"[^>]*data-testid="mobile-moments-nav"|data-testid="mobile-moments-nav"[^>]*aria-current="page"/,
    );
  });

  it("removes the language menu for historical locale preferences while retaining personal-data export", () => {
    for (const persistedLanguage of ["en", "de", "fr", "ar"]) {
      (globalThis as any).localStorage = {
        getItem: (key: string) =>
          key === "rhythm_language_v1" ? persistedLanguage : null,
        setItem: () => {},
      };
      const html = renderToString(
        <LanguageProvider>
          <PersonalDataExportButton surface="bottom_nav" />
        </LanguageProvider>,
      );
      expect(html).not.toContain("اختر اللغة");
      expect(html).not.toContain("data-language-option");
      expect(html).not.toContain("English");
      expect(html).not.toContain("Deutsch");
      expect(html).not.toContain("Français");
      expect(html).toContain('data-testid="personal-data-export"');
      expect(html).toContain(persistedLanguage === "ar" ? "تصدير بياناتي" : "Export my data");
    }
  });
});
