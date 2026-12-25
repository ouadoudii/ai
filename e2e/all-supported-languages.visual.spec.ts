import { expect, test } from "./support/scopedTest";

type LegacyLanguage = "en" | "ar" | "de" | "fr";

const legacyLanguages: LegacyLanguage[] = ["en", "ar", "de", "fr"];

const arabic = {
  today: "اليوم",
  discoveries: "اكتشافاتك",
  moments: "لحظاتي",
  desktopMoments: "لحظات",
  homeHeading: "مرحباً بك 👋",
  captureDay: "سجّل يومك",
  captureAction: "سجّل لحظة",
  recentMoments: "لحظاتك الأخيرة",
  captureTitle: "ما اللحظة التي تريد تسجيلها؟",
  photo: "صورة",
  speak: "احكِ لي",
  foodLabel: "الطعام",
  foodTitle: "ماذا أكلت؟",
  mealPlaceholder: "ابدأ بالكتابة… مثلاً طاجين",
  chooseByPicture: "اختر بالصورة",
  pictureHelp: "أو ابدأ بالكتابة لتضييق الاختيارات",
  photoSection: "الصورة",
  addPhoto: "أضف صورتك",
  addNote: "أضف ملاحظة",
  saveMeal: "حفظ الوجبة",
  footer: "اكتب القليل فقط — سنساعدك في الباقي.",
  close: "إغلاق",
};

const english: typeof arabic = {
  today: "Today", discoveries: "Discoveries", moments: "My moments",
  desktopMoments: "moments", homeHeading: "Welcome back 👋", captureDay: "Capture your day",
  captureAction: "Add a moment", recentMoments: "Your recent moments",
  captureTitle: "What would you like to capture?", photo: "Photo", speak: "Tell me",
  foodLabel: "Food", foodTitle: "What did you have?",
  mealPlaceholder: "Start typing… e.g. chicken pasta", chooseByPicture: "Choose by picture",
  pictureHelp: "Or start typing to narrow the choices", photoSection: "Photo",
  addPhoto: "Add your photo", addNote: "Add a note", saveMeal: "Save meal",
  footer: "Type a little — we’ll help with the rest.", close: "Close",
};

async function seedReturningGuest(page: any, language: LegacyLanguage) {
  await page.addInitScript(
    ({ language }) => {
      if (!sessionStorage.getItem("full-language-flow-seeded")) {
        sessionStorage.setItem("full-language-flow-seeded", "true");
        localStorage.removeItem("rhythm_ui_language_v2");
        localStorage.setItem("rhythm_language_v1", language);
      }
      localStorage.setItem("cary_access_mode_v1", "guest");
      localStorage.setItem("cary_onboarding_v2_complete", "true");
      localStorage.setItem("nimmapp_moments_v2", "[]");
      localStorage.setItem("nimmapp_checkins_v2", "[]");
      sessionStorage.setItem("nimmapp_checkin_auto_opened", "true");
    },
    { language },
  );
}

for (const legacyLanguage of legacyLanguages) {
  test(`legacy ${legacyLanguage} uses the supported language throughout the full food flow`, async ({
    page,
  }, testInfo) => {
    const locale = legacyLanguage === "ar" ? "ar" : "en";
    const copy = locale === "ar" ? arabic : english;
    await seedReturningGuest(page, legacyLanguage);
    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    await expect(
      page.getByRole("heading", { name: copy.homeHeading, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(copy.captureDay, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: copy.recentMoments, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: copy.discoveries, exact: true }),
    ).toBeVisible();
    if (testInfo.project.name === "android-arabic") {
      await expect(page.getByTestId("mobile-moments-nav")).toBeVisible();
      await expect(
        page.getByTestId("personal-data-export").filter({ visible: true }),
      ).toHaveCount(1);
    } else {
      await expect(
        page
          .getByRole("navigation")
          .getByRole("button", { name: copy.desktopMoments, exact: true }),
      ).toBeVisible();
      await expect(
        page.getByTestId("personal-data-export").filter({ visible: true }),
      ).toHaveCount(1);
    }
    await expect(
      page
        .getByRole("button", { name: copy.today, exact: true })
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await expect(page.getByTestId("language-picker-opener")).toHaveCount(0);
    await expect(page.locator("[data-language-option]")).toHaveCount(0);
    // The capture CTA must remain actionable on both desktop and mobile.
    await expect(
      page
        .getByRole("button", { name: copy.captureAction, exact: true })
        .filter({ visible: true })
        .first(),
    ).toBeEnabled();

    await page
      .getByRole("button", { name: copy.captureAction, exact: true })
      .filter({ visible: true })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: copy.captureTitle, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: copy.photo, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: copy.speak, exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: copy.photo, exact: true }).click();
    await expect(
      page.getByText(copy.foodLabel, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: copy.foodTitle, exact: true }),
    ).toBeVisible();
    await expect(page.getByPlaceholder(copy.mealPlaceholder)).toBeVisible();
    await expect(
      page.getByText(copy.chooseByPicture, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(copy.pictureHelp, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(copy.photoSection, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(copy.addPhoto, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: copy.addNote, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: copy.saveMeal, exact: true }),
    ).toBeVisible();
    await expect(page.getByText(copy.footer, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: copy.close, exact: true }),
    ).toBeVisible();
  });
}

for (const legacyLanguage of legacyLanguages) {
  test(`supported UI for legacy ${legacyLanguage} survives reload`, async ({ page }) => {
    const locale = legacyLanguage === "ar" ? "ar" : "en";
    const copy = locale === "ar" ? arabic : english;
    await seedReturningGuest(page, legacyLanguage);
    await page.goto("/");
    for (let visit = 0; visit < 2; visit += 1) {
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      await expect(page.getByRole("heading", { name: copy.homeHeading, exact: true })).toBeVisible();
      if (visit === 0) await page.reload();
    }
  });
}
