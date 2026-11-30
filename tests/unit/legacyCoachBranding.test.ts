import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const runtimeFiles = [
  "../../src/components/Header.tsx",
  "../../src/components/FoodCoachView.tsx",
  "../../src/components/NutritionTypeAnalysisView.tsx",
  "../../src/components/CaringGuardian.tsx",
  "../../src/components/CaringVoiceHero.tsx",
  "../../src/utils/guardianLocalization.ts",
  "../../src/utils/coachEngine.ts",
  "../../src/apiClient.ts",
  "../../src/i18n/translations.ts",
  "../../api/voice-checkin.ts",
  "../../api/voice-intent.ts",
  "../../api/[...path].ts",
  "../../metadata.json",
  "../../public/cary-animal-companions.svg",
] as const;

describe("legacy coach branding", () => {
  it.each(runtimeFiles)(
    "does not expose the retired name in %s",
    (relativePath) => {
      const source = readFileSync(
        fileURLToPath(new URL(relativePath, import.meta.url)),
        "utf8",
      );
      expect(source).not.toMatch(/\bCary\b|كاري/u);
    },
  );

  it("renders the Arabic coach label in both responsive navigation surfaces", () => {
    const app = readFileSync(
      fileURLToPath(new URL("../../src/App.tsx", import.meta.url)),
      "utf8",
    );
    const header = readFileSync(
      fileURLToPath(new URL("../../src/components/Header.tsx", import.meta.url)),
      "utf8",
    );
    const i18n = readFileSync(
      fileURLToPath(new URL("../../src/i18n.tsx", import.meta.url)),
      "utf8",
    );
    expect(app).toContain('data-testid="mobile-coach-nav"');
    expect(app).toContain('{t("navCoach")}');
    expect(app).not.toMatch(/>Coach<\/button>/);
    expect(header).toContain('data-testid="desktop-coach-nav"');
    expect(header).toContain('{t("navCoach")}');
    expect(header).not.toMatch(/<MessageSquare[^>]*\/>\s*Coach/);
    expect(i18n).toContain("navCoach:{en:'Coach',ar:'المرشد'}");
  });
});
