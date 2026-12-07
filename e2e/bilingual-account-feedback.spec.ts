import { expect, test } from '@playwright/test';

test('account validation and pending login feedback follow the selected UI language', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  let attempts = 0;
  let finishRequest: () => void = () => {};
  const pending = new Promise<void>(resolve => { finishRequest = resolve; });
  await page.route('**/auth/v1/token?grant_type=password', async route => {
    attempts += 1;
    await pending;
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ msg: 'PRIVATE_PROVIDER_DETAIL' }),
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /تسجيل الدخول/ }).first().click();
  const picker = page.getByTestId('ui-language-choice');
  const email = page.locator('input[type="email"]');
  const password = page.locator('input[type="password"]');

  await page.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click();
  await expect(email).toHaveAccessibleDescription('أدخل بريدك الإلكتروني.');
  await picker.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(email).toHaveAccessibleDescription('Enter your email address.');
  await expect.poll(() => email.evaluate(input => (input as HTMLInputElement).validationMessage)).toBe('Enter your email address.');

  await email.fill('qa@example.invalid');
  await password.fill('safe-test-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  try {
    await expect.poll(() => attempts).toBe(1);
    await picker.getByRole('button', { name: 'العربية' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  } finally {
    finishRequest();
  }

  const feedback = page.locator('#account-form-feedback');
  await expect(feedback).toContainText('تعذر تسجيل الدخول');
  await expect(feedback).not.toContainText('Could not sign in');
  await expect(feedback).not.toContainText('PRIVATE_PROVIDER_DETAIL');
  await picker.getByRole('button', { name: 'English' }).click();
  await expect(feedback).toContainText('Could not sign in');
  await expect(feedback).not.toContainText('تعذر تسجيل الدخول');
  await expect(email).toHaveValue('qa@example.invalid');
  await expect(password).toHaveValue('safe-test-password');
  await expect(email).toHaveAttribute('aria-describedby', 'account-form-feedback');
  await expect(password).toHaveAttribute('aria-describedby', 'account-form-feedback');
  expect(attempts).toBe(1);
});
