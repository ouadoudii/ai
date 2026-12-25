import { expect, test, type Page } from './support/scopedTest';
import type { FoodMoment } from '../src/types';

test.use({ storageState: { cookies: [], origins: [] } });
// Observe unexpected egress without sending test fixtures to the production service.
test.beforeEach(async ({ page }) => {
  await page.route(/(supabase\.co|huggingface\.co|hf\.co|xethub\.hf\.co)\//, route => route.abort());
});

const journalKey = 'nimmapp_moments_v2';
const records = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]') as FoodMoment[], journalKey);
const selectLanguage = (page: Page, locale: 'ar' | 'en') =>
  page.getByTestId('ui-language-choice').filter({ visible: true }).getByRole('button', { name: locale === 'en' ? 'English' : 'العربية' });
const photoChooser = async (page: Page, name: string) => {
  const event = page.waitForEvent('filechooser');
  await page.getByRole('button', { name, exact: true }).click();
  return event;
};

const localeCopy = {
  ar: { first: /سجّل أول وجبة/, add: 'سجّل وجبة', edit: 'تعديل', editing: 'عدّل الوجبة', save: 'احفظ الوجبة', journal: 'اليوميات والتسلسل الزمني', dish: 'شكشوكة', other: 'طبقي ليس هنا', otherTitle: 'وجبة أخرى', photo: 'صورتي الخاصة', photoTitle: 'وجبة بصورتي', replace: 'استبدل الصورة', remove: 'أزل الصورة', skip: 'تخطَّ', fullness: 'شعرت بشبع مريح' },
  en: { first: /Log your first meal/, add: 'Log a meal', edit: 'Edit', editing: 'Edit meal', save: 'Save meal', journal: 'Journal & timeline', dish: 'Shakshuka', other: 'My dish isn’t here', otherTitle: 'Another meal', photo: 'Your own photo', photoTitle: 'Meal with my photo', replace: 'Replace photo', remove: 'Remove photo', skip: 'Skip', fullness: 'Comfortably full' },
} as const;

for (const locale of ['ar', 'en'] as const) {
  const copy = localeCopy[locale];
  test(`guest ${locale}: local dish -> journal -> edit -> reload -> change language, with no input requirement`, async ({ page }) => {
    const mutations: string[] = [];
    page.on('request', request => {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) mutations.push(request.url());
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await selectLanguage(page, locale).click();
    await expect(selectLanguage(page, locale)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await page.getByRole('button', { name: copy.first }).click();
    const dialog = page.getByRole('dialog', { name: copy.add });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('today-visual-meal')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('textarea, input:not([type=file]), [contenteditable]')).toHaveCount(0);
    await expect(dialog.locator('input[type=file]')).toHaveCount(1);
    await expect(dialog.locator('input[capture]')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: copy.save })).toBeDisabled();
    await expect.poll(() => dialog.locator('img').evaluateAll(imgs => imgs.filter(item => {
      const img = item as HTMLImageElement;
      return img.naturalWidth === 384 && img.src.startsWith('data:image/webp;base64,');
    }).length)).toBe(4);
    await dialog.getByRole('button', { name: copy.dish, exact: true }).click();
    await dialog.getByRole('button', { name: copy.skip, exact: true }).last().click();
    await dialog.getByRole('button', { name: copy.save }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('today-visual-meal')).toBeVisible();
    await expect(page.getByTestId('voice-home-mic')).toHaveCount(0);
    const [saved] = await records(page);
    expect(saved).toMatchObject({ mealSelection: { kind: 'catalog', id: 'shakshuka' }, title: copy.dish, category: 'meal', time: '', location: '', imageUrl: '' });
    for (const absent of ['mealFullness', 'fullnessLevel', 'hungerLevel', 'nutrition', 'rating', 'mood']) expect(saved).not.toHaveProperty(absent);

    await page.getByTestId('today-visual-journal').click();
    await expect(page.getByRole('heading', { name: copy.journal })).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    const row = page.getByTestId(`timeline-moment-${saved.id}`);
    const openEdit = async () => {
      await row.click();
      await page.getByTestId('moment-detail-modal').getByRole('button', { name: copy.edit, exact: true }).click();
    };
    await openEdit();
    const editing = page.getByRole('dialog', { name: copy.editing });
    await expect(editing).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(row).toBeFocused();
    await openEdit();
    await expect(editing.getByRole('button', { name: copy.dish, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await editing.getByRole('button', { name: copy.other, exact: true }).click();
    await editing.getByRole('button', { name: copy.fullness, exact: true }).click();
    await editing.getByRole('button', { name: copy.save, exact: true }).click();
    await expect(editing).toHaveCount(0);
    await expect(page.getByTestId(`timeline-moment-${saved.id}`)).toContainText(copy.otherTitle);

    const historical = { id: 'history-1', title: 'طاجين Alba café', label: 'locally stored label', category: 'lunch', date: '2026-01-01', time: '', notes: 'ملحوظة lunch', location: '', imageUrl: '', tags: [], createdAt: 1 } satisfies FoodMoment;
    await page.evaluate(({ historical, key }) => {
      const entries = JSON.parse(localStorage.getItem(key) || '[]');
      localStorage.setItem(key, JSON.stringify([...entries, historical]));
    }, { historical, key: journalKey });
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.getByTestId('today-visual-meal')).toBeVisible();
    await page.getByTestId('today-visual-journal').click();
    const other = locale === 'ar' ? 'en' : 'ar';
    await selectLanguage(page, other).click();
    await expect(page.locator('html')).toHaveAttribute('dir', other === 'ar' ? 'rtl' : 'ltr');
    await expect(page.getByTestId(`timeline-moment-${saved.id}`)).toContainText(localeCopy[other].otherTitle);
    await expect(page.getByTestId('timeline-moment-history-1')).toContainText(historical.title);
    expect(await records(page)).toEqual([expect.objectContaining({ id: saved.id, createdAt: saved.createdAt, title: copy.otherTitle, mealSelection: { kind: 'unlisted' }, mealFullness: 'comfortably-full', imageUrl: '' }), historical]);
    expect(mutations).toEqual([]);
  });

  test(`guest ${locale}: all stock dishes load and save after the gate loses connectivity`, async ({ browserName, context, page }) => {
    expect(browserName).toBe('chromium');
    await page.goto('/');
    await selectLanguage(page, locale).click();
    await context.setOffline(true);
    await page.getByRole('button', { name: copy.first }).click();
    const dialog = page.getByRole('dialog', { name: copy.add });
    await expect.poll(() => dialog.locator('img').evaluateAll(imgs =>
      imgs.filter(img => (img as HTMLImageElement).naturalWidth === 384).length)).toBe(4);
    await dialog.getByRole('button', { name: copy.dish, exact: true }).click();
    await dialog.getByRole('button', { name: copy.save }).click();
    await page.getByTestId('today-visual-journal').click();
    const [saved] = await records(page);
    const entry = page.getByTestId(`timeline-moment-${saved.id}`);
    await expect(entry).toContainText(copy.dish);
    await expect.poll(() => entry.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(384);
    expect(saved.imageUrl).toBe('');
    expect(saved.mealSelection).toEqual({ kind: 'catalog', id: 'shakshuka' });
  });

  test(`guest ${locale}: actual native chooser, local preview, recover cancel/error, replace, remove and reopen`, async ({ page }) => {
    const transmitted: string[] = [];
    page.on('request', request => { if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) || /\/api\//.test(request.url())) transmitted.push(request.url()); });
    await page.goto('/');
    await selectLanguage(page, locale).click();
    await page.getByRole('button', { name: copy.first }).click();
    const dialog = page.getByRole('dialog', { name: copy.add });
    const png = async (color: string) => Buffer.from(await page.evaluate(color => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 720;
      const context = canvas.getContext('2d')!;
      context.fillStyle = color;
      context.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png').split(',')[1];
    }, color), 'base64');
    const attach = async (label: string, buffer: Buffer) =>
      (await photoChooser(page, label)).setFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer });
    const preview = dialog.getByTestId('visual-meal-photo-preview');
    await (await photoChooser(page, copy.photo)).setFiles([]);
    await expect(preview).toHaveCount(0);
    await attach(copy.photo, Buffer.from('invalid file'));
    await expect(dialog.getByRole('alert')).toBeVisible();
    await attach(copy.photo, await png('#ae4420'));
    await expect(preview).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(960);
    const first = await preview.getAttribute('src');
    await (await photoChooser(page, copy.replace)).setFiles([]);
    await expect(preview).toHaveAttribute('src', first!);
    await attach(copy.replace, await png('#288a65'));
    await expect(preview).not.toHaveAttribute('src', first!);
    await dialog.getByRole('button', { name: copy.remove }).click();
    await expect(preview).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: copy.save })).toBeDisabled();
    await attach(copy.photo, await png('#7059a0'));
    const final = await preview.getAttribute('src');
    expect(final).toMatch(/^data:image\/jpeg;base64,/);
    await dialog.getByRole('button', { name: copy.save }).click();
    await expect(dialog).toHaveCount(0);
    const [saved] = await records(page);
    expect(saved).toMatchObject({ title: copy.photoTitle, mealSelection: { kind: 'own-photo' }, imageUrl: final });
    await page.reload();
    await page.getByTestId('today-visual-journal').click();
    await page.getByTestId(`timeline-moment-${saved.id}`).click();
    const detail = page.getByRole('dialog', { name: copy.photoTitle });
    await expect(detail.locator('img')).toHaveAttribute('src', final!);
    await detail.getByRole('button', { name: copy.edit, exact: true }).click();
    await expect(page.getByRole('dialog', { name: copy.editing }).getByTestId('visual-meal-photo-preview')).toHaveAttribute('src', final!);
    expect(transmitted).toEqual([]);
  });
}

test('a visual meal survives a retriable storage failure without a duplicate', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: localeCopy.ar.first }).click();
  const dialog = page.getByRole('dialog', { name: localeCopy.ar.add });
  await dialog.getByRole('button', { name: localeCopy.ar.dish, exact: true }).click();
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    let failOnce = true;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && failOnce) {
        failOnce = false;
        throw new DOMException('Synthetic quota check', 'QuotaExceededError');
      }
      return original.call(this, name, value);
    };
  }, journalKey);
  await dialog.getByRole('button', { name: localeCopy.ar.save }).click();
  await expect(dialog.getByRole('alert')).toContainText('مساحة تخزين المتصفح ممتلئة');
  await expect(dialog.getByRole('button', { name: localeCopy.ar.dish })).toHaveAttribute('aria-pressed', 'true');
  expect(await records(page)).toEqual([]);
  await dialog.getByRole('button', { name: localeCopy.ar.save }).click();
  await expect(dialog).toHaveCount(0);
  expect(await records(page)).toHaveLength(1);
});

test('the App readers group real visual Shakshuka IDs across languages and ignore neutral dishes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: localeCopy.ar.first }).click();
  const stock = page.getByTestId('visual-dish-shakshuka');
  const saveCurrent = async (locale: 'ar' | 'en') => {
    await page.getByRole('button', { name: localeCopy[locale].save, exact: true }).click();
    await expect(page.getByTestId('visual-meal-dialog')).toHaveCount(0);
  };
  const open = () => page.getByTestId('today-visual-meal').click();
  for (const locale of ['ar', 'en'] as const) {
    if (locale === 'en') { await selectLanguage(page, locale).click(); await open(); }
    await stock.click();
    await saveCurrent(locale);
    // Two copies of each neutral type in each locale would otherwise be a false recurring dish.
    for (let index = 0; index < 2; index++) {
      await open();
      await page.getByRole('button', { name: localeCopy[locale].other, exact: true }).click();
      await saveCurrent(locale);
      await open();
      const chooser = await photoChooser(page, localeCopy[locale].photo);
      const pixels = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 16;
        canvas.getContext('2d')!.fillRect(0, 0, 16, 16);
        return canvas.toDataURL('image/png').split(',')[1];
      });
      await chooser.setFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: Buffer.from(pixels, 'base64') });
      await expect(page.getByTestId('visual-meal-photo-preview')).toBeVisible();
      await saveCurrent(locale);
    }
  }
  const created = await records(page);
  expect(created.filter(entry => entry.mealSelection?.kind === 'catalog').map(entry => entry.title)).toEqual(['Shakshuka', 'شكشوكة']);
  expect(created.filter(entry => entry.mealSelection?.kind === 'own-photo')).toHaveLength(4);
  expect(created.filter(entry => entry.mealSelection?.kind === 'unlisted')).toHaveLength(4);
  const neutral = created.find(entry => entry.mealSelection?.kind === 'unlisted')!;
  await page.reload();
  await page.getByTestId('today-visual-journal').click();
  await page.getByTestId(`timeline-moment-${neutral.id}`).click();
  await expect(page.getByRole('dialog', { name: localeCopy.en.otherTitle })).toBeVisible();
  await page.keyboard.press('Escape');

  // Today/Journal is the picture-first pilot. Keep the same guest and persisted
  // journal, but exercise the existing App/Discoveries consumer of that data.
  await page.evaluate(journalKey => {
    const entries = JSON.parse(localStorage.getItem(journalKey) || '[]');
    const legacy = ['Harira', 'Lentil soup', 'Pancakes', 'Tajine'].map((title, index) => ({
      id: `legacy-dish-${index}`, title, createdAt: index + 1, date: '2026-01-01', time: '12:30',
      label: '', location: '', imageUrl: '', category: 'lunch', tags: [],
    }));
    localStorage.setItem(journalKey, JSON.stringify([...entries, ...legacy]));
    localStorage.removeItem('rhythm_guest_meal_first_v1');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    localStorage.setItem('rhythm_e2e_intro_fixture', JSON.stringify({ summary: 'Returning QA guest', confirmedAt: 1 }));
  }, journalKey);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Discoveries', exact: true }).click();
  const recurring = page.getByTestId('recurring-meal-item');
  const memory = page.getByTestId('personal-meal-memory-item');
  await expect(recurring).toHaveCount(1);
  await expect(recurring).toContainText('Shakshuka');
  await expect(recurring).toContainText('logged 2×');
  await expect(memory).toHaveCount(1);
  await expect(memory).toContainText('Shakshuka');
  await expect(page.getByTestId('meal-variety-summary')).toContainText('5 different meals across your last 6 entries');
  await selectLanguage(page, 'ar').click();
  await expect(recurring).toHaveCount(1);
  await expect(recurring).toContainText('شكشوكة');
  await expect(recurring).toContainText('2×');
  await expect(memory).toHaveCount(1);
  await expect(memory).toContainText('شكشوكة');
  await expect(page.getByTestId('meal-variety-summary')).toContainText('5 وجبات مختلفة ضمن آخر 6 تدوينات');
  expect((await records(page)).find(entry => entry.id === neutral.id)).toEqual(neutral);

  await page.getByRole('navigation').getByRole('button', { name: 'اليوم', exact: true }).click();
  const repeatLatest = page.getByTestId('repeat-latest-meal');
  await expect(repeatLatest).toContainText('شكشوكة');
  await repeatLatest.click();
  await expect.poll(async () => (await records(page))[0]).toMatchObject({
    mealSelection: { kind: 'catalog', id: 'shakshuka' }, imageUrl: '', tags: ['Repeated'],
  });
});
