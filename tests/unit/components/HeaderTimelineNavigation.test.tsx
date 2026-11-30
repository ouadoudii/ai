import React from "react";
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { readFileSync } from "node:fs";
import { Header } from "../../../src/components/Header";
import { LanguageProvider } from "../../../src/i18n";

describe("desktop Header timeline navigation", () => {
  it("exposes the full moments timeline as a primary desktop destination", () => {
    const html = renderToString(
      <LanguageProvider>
        <Header
          activeTab="timeline"
          setActiveTab={() => undefined}
          onOpenAddModal={() => undefined}
        />
      </LanguageProvider>,
    );

    expect(html).toContain("التنقل الرئيسي");
    expect(html).toContain("لحظات");
    expect(html).toContain("bg-[#315F4F] text-white shadow-sm");
  });

  it("provides a spacious desktop shell with a distinct capture action", () => {
    const html = renderToString(
      <LanguageProvider>
        <Header
          activeTab="today"
          setActiveTab={() => undefined}
          onOpenAddModal={() => undefined}
        />
      </LanguageProvider>,
    );

    expect(html).toContain("max-w-[1280px]");
    expect(html).toContain("h-20");
    expect(html).toContain('data-testid="desktop-capture-button"');
    expect(html).toContain("bg-[#A15E3D] text-white");
    expect(html).toContain("rounded-2xl p-1.5");
    expect(html).toContain("التنقل الرئيسي");
  });

  it("renders one Arabic keyboard skip link targeting the focusable main landmark", () => {
    const html = renderToString(
      <LanguageProvider>
        <Header activeTab="type_analysis" setActiveTab={() => undefined} onOpenAddModal={() => undefined} />
      </LanguageProvider>,
    );
    expect(html.match(/<nav\b/g)).toHaveLength(1);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html.match(/href="#rhythm-main"/g)).toHaveLength(1);
    expect(html).toContain("انتقل إلى المحتوى الرئيسي");
    expect(html.indexOf('href="#rhythm-main"')).toBeLessThan(html.indexOf("<nav"));
    const app = readFileSync(new URL("../../../src/App.tsx", import.meta.url), "utf8");
    expect(app).toMatch(/<main\s+id="rhythm-main"\s+tabIndex=\{-1\}/);
  });

  it("removes the obsolete language picker while retaining direct data export", () => {
    const html = renderToString(
      <LanguageProvider>
        <Header
          activeTab="today"
          setActiveTab={() => undefined}
          onOpenAddModal={() => undefined}
        />
      </LanguageProvider>,
    );

    expect(html).not.toContain("language-picker-opener");
    expect(html).not.toContain('aria-haspopup="dialog"');
    expect(html).toContain('data-testid="personal-data-export"');
    expect(html).toContain("تصدير بياناتي");
  });
});
