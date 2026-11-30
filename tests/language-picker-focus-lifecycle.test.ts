import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const source = readFileSync(
  new URL("../src/components/LanguagePicker.tsx", import.meta.url),
  "utf8",
);

test("bilingual shell uses direct pressed buttons and retains direct data export", () => {
  expect(source).not.toContain("data-language-option");
  expect(source).not.toContain("openerRef");
  expect(source).toContain("onClick={() => setLanguage(locale)}");
  expect(source).toContain("aria-pressed={language === locale}");
  expect(source).toContain("['ar', 'en']");
  expect(source).toContain('data-testid="personal-data-export"');
  expect(source).toContain('aria-label={ar ? "تصدير بياناتي" : "Export my data"}');
});
