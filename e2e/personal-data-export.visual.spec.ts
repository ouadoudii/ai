import { expect, test } from "./support/scopedTest";

const realMoment = {
  id: "moment-user-export",
  title: "بيض مسلوق + pain complet",
  label: "Breakfast",
  category: "breakfast",
  date: "2026-09-30",
  time: "08:15",
  location: "Home",
  locationCategory: "home",
  imageUrl: "",
  rating: 5,
  mood: "satisfied",
  hungerLevel: 3,
  fullnessLevel: 4,
  eatingPace: "normal",
  distraction: "none",
  energyAfter: "neutral",
  coachFeedback: { title: "Saved", message: "ok", type: "praise" },
  notes: "Kaffee بلا سكر",
  tags: [],
  createdAt: 1,
};
const demoMoment = { ...realMoment, id: "moment-1", title: "DEMO" };

async function seed(page: any) {
  await page.addInitScript(
    ({ realMoment, demoMoment }) => {
      localStorage.setItem("rhythm_language_v1", "en");
      localStorage.setItem(
        "nimmapp_moments_v2",
        JSON.stringify([realMoment, demoMoment]),
      );
      localStorage.setItem("nimmapp_checkins_v2", "[]");
      localStorage.setItem("cary_access_mode_v1", "guest");
      localStorage.setItem("cary_onboarding_v2_complete", "true");
      localStorage.setItem(
        "rhythm_e2e_intro_fixture",
        JSON.stringify({
          summary: "I want to understand my rhythm.",
          priorities: [],
          preferences: [],
          rawIntro: "I want to understand my rhythm.",
          confirmedAt: 1,
          firstPlan: {
            title: "Observe your rhythm",
            rationale: "Notice what repeats.",
            focusAreas: [],
            firstStep: "Capture your next check-in.",
            phase: "midday",
          },
        }),
      );
      sessionStorage.setItem("nimmapp_checkin_auto_opened", "true");
    },
    { realMoment, demoMoment },
  );
}

for (const surface of [
  { name: "desktop", viewport: { width: 1280, height: 900 } },
  { name: "mobile", viewport: { width: 390, height: 844 } },
]) {
  test(`${surface.name}: downloads private multilingual Moment backup`, async ({
    page,
  }) => {
    await page.setViewportSize(surface.viewport);
    await seed(page);
    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const button = page
      .getByTestId("personal-data-export")
      .filter({ visible: true });
    await expect(button).toHaveCount(1);
    await expect(button).toBeVisible();
    await expect(page.getByTestId("language-picker-opener")).toHaveCount(0);
    await expect(page.locator("[data-language-option]")).toHaveCount(0);
    const downloadPromise = page.waitForEvent("download");
    await button.click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(
      /^moment-data-\d{4}-\d{2}-\d{2}\.json$/,
    );
    const path = await download.path();
    expect(path).toBeTruthy();
    const text = await (
      await import("node:fs/promises")
    ).readFile(path!, "utf8");
    const payload = JSON.parse(text);
    expect(payload.schemaVersion).toBe(1);
    expect(payload.moments).toHaveLength(1);
    expect(payload.moments[0].title).toBe("بيض مسلوق + pain complet");
    expect(payload.moments[0].notes).toBe("Kaffee بلا سكر");
    expect(text).not.toContain("DEMO");
    await page.screenshot({
      path: `test-results/personal-data-export-${surface.name}.png`,
      fullPage: true,
    });
  });
}
