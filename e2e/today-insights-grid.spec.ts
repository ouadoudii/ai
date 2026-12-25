import { test, expect, type Locator } from './support/scopedTest';

async function openArabicToday(page: import('@playwright/test').Page) {
  // Exercise the Today layout after the existing guest gate; separate tests cover the gate itself.
  await page.addInitScript(() => {
    localStorage.setItem('rhythm_language_v1', 'ar');
    localStorage.setItem('cary_access_mode_v1', 'guest');
    localStorage.setItem('cary_onboarding_v2_complete', 'true');
    localStorage.setItem('rhythm_voice_entry_seen_v1', 'true');
    sessionStorage.setItem('nimmapp_checkin_auto_opened', 'true');
  });
  await page.goto('/');
  await expect(page.getByTestId('today-organic-hero')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', /^ar(?:-|$)/);
}

// Read all boxes in one browser task. Separate boundingBox calls can straddle
// a font or content layout shift above the grid and compare different frames.
async function readGridLayout(grid: Locator) {
  return grid.evaluate(element => {
    const cells = Array.from(element.children, cell => {
      const {left, top, bottom, width} = cell.getBoundingClientRect();
      return {left, top, bottom, width};
    });
    return {cells, documentWidth: document.documentElement.scrollWidth, viewportWidth: window.innerWidth};
  });
}

test('desktop insights form two readable columns below the voice action', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openArabicToday(page);
  await expect(page.getByTestId('voice-home-mic')).toBeVisible();
  const grid = page.getByTestId('today-insights-grid');
  await expect(grid).toBeVisible();
  await expect(grid.locator(':scope > div')).toHaveCount(4);
  const {cells: [first, second]} = await readGridLayout(grid);
  expect(first.width).toBeGreaterThan(0);
  expect(second.width).toBeGreaterThan(0);
  expect(Math.abs(first.top - second.top)).toBeLessThan(3);
  expect(Math.abs(first.left - second.left)).toBeGreaterThan(100);
});

test('mobile insights remain stacked with no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openArabicToday(page);
  const grid = page.getByTestId('today-insights-grid');
  await expect(grid).toBeVisible();
  await expect(grid.locator(':scope > div')).toHaveCount(4);
  const {cells, documentWidth, viewportWidth} = await readGridLayout(grid);
  for (const [index, cell] of cells.entries()) {
    expect(cell.width).toBeGreaterThan(0);
    expect(Math.abs(cell.left - cells[0].left)).toBeLessThan(1);
    if (index > 0) expect(cell.top).toBeGreaterThan(cells[index - 1].bottom);
  }
  expect(documentWidth).toBeLessThanOrEqual(viewportWidth);
});
