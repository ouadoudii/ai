import { expect, test } from "./support/scopedTest";

async function seedReturningGuest(page: any) {
  await page.addInitScript(() => {
    localStorage.setItem("rhythm_language_v1", "en");
    localStorage.setItem("cary_access_mode_v1", "guest");
    localStorage.setItem("cary_onboarding_v2_complete", "true");
    localStorage.setItem("nimmapp_moments_v2", "[]");
    localStorage.setItem("nimmapp_checkins_v2", "[]");
    sessionStorage.setItem("nimmapp_checkin_auto_opened", "true");
  });
}

test("the bilingual shell keeps language and data export independently accessible", async ({
  page,
}) => {
  await seedReturningGuest(page);
  await page.goto("/");

  await expect(page.getByTestId("language-picker-opener")).toHaveCount(0);
  await expect(page.locator("[data-language-option]")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "اختر اللغة" })).toHaveCount(0);
  const exportButton = page
    .getByTestId("personal-data-export")
    .filter({ visible: true });
  await expect(exportButton).toHaveCount(1);
  await expect(exportButton).toHaveAccessibleName("تصدير بياناتي");
  const picker = page.getByTestId("ui-language-choice").filter({ visible: true });
  const english = picker.getByRole("button", { name: "English" });
  await english.focus();
  await english.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(english).toHaveAttribute("aria-pressed", "true");
  await expect(exportButton).toHaveAccessibleName("Export my data");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'Rhythm helps you easily log food, sleep, energy and well-being, then reveals patterns when they really repeat.');
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Rhythm');
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', 'Discover what shapes your everyday rhythm without turning your life into a tracking project.');
  await picker.getByRole("button", { name: "العربية" }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'يساعدك ريثم على تسجيل الطعام والنوم والطاقة والعافية بسهولة، ثم يوضح الأنماط عندما تتكرر فعلاً.');
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'ريثم');
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', 'اكتشف ما يؤثر في إيقاع حياتك اليومية بدون أن تتحول حياتك إلى مشروع للتتبع.');
  await expect(exportButton).toHaveAccessibleName("تصدير بياناتي");
  await exportButton.focus();
  await expect(exportButton).toBeFocused();
  await page.screenshot({
    path: "test-results/arabic-only-export-accessibility.png",
    fullPage: true,
  });
});
