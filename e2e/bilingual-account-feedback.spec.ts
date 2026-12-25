import { expect, test, type Page, type Request } from './support/scopedTest';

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

const loginRoute = '**/auth/v1/token?grant_type=password';
const signupRoute = '**/auth/v1/signup*';
const testEmail = 'qa@example.invalid';
const testPassword = 'safe-test-password';
const providerError = { msg: 'PRIVATE_PROVIDER_DETAIL' };
const testSession = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  user: { id: 'test-user', email: testEmail },
};

async function openEnglishAccountForm(page: Page, form: 'Sign in' | 'Create an account') {
  await page.goto('/');
  await page.getByTestId('ui-language-choice').getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: new RegExp(`^${form}`) }).click();
  await page.getByLabel('Email address').fill(testEmail);
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
}

async function deferAuthResponse(page: Page, url: string, status: number, json: object) {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let start!: (request: Request) => void;
  const started = new Promise<Request>(resolve => { start = resolve; });
  let intercepted = false;
  await page.route(url, async route => {
    if (intercepted) return route.abort('blockedbyclient');
    intercepted = true;
    start(route.request());
    await pending;
    await route.fulfill({ status, json });
  });
  return {
    started,
    async complete() {
      const request = await started;
      const finished = page.waitForEvent('requestfinished', candidate => candidate === request);
      release();
      await finished;
      // Let the app consume the response and render before asserting that nothing changed.
      await page.evaluate(() => new Promise<void>(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }));
    },
  };
}

for (const { outcome, url, status, body } of [
  { outcome: 'login error', url: loginRoute, status: 401, body: providerError },
  { outcome: 'login session', url: loginRoute, status: 200, body: testSession },
  { outcome: 'signup error', url: signupRoute, status: 422, body: providerError },
  { outcome: 'signup confirmation', url: signupRoute, status: 200, body: { user: testSession.user } },
  { outcome: 'signup session', url: signupRoute, status: 200, body: testSession },
]) {
  test(`ignores a delayed ${outcome} after switching forms and language`, async ({ page }) => {
    const fromLogin = url === loginRoute;
    const submitName = fromLogin ? 'Sign in' : 'Create an account';
    await openEnglishAccountForm(page, submitName);
    const response = await deferAuthResponse(page, url, status, body);
    await page.getByRole('button', { name: submitName, exact: true }).click();
    await response.started;
    await expect(page.locator('form')).toHaveAttribute('aria-busy', 'true');

    await page.getByRole('button', {
      name: fromLogin ? 'Create a new account' : 'Already have an account? Sign in',
    }).click();
    await page.getByTestId('ui-language-choice').getByRole('button', { name: 'العربية' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await response.complete();

    await expect(page.getByRole('heading', { name: fromLogin ? 'إنشاء حساب' : 'مرحباً بعودتك' })).toBeVisible();
    await expect(page.getByRole('status')).toHaveCount(0);
    await expect(page.getByLabel('البريد الإلكتروني')).toHaveValue(testEmail);
    await expect(page.getByLabel('كلمة المرور')).toHaveValue(testPassword);
    await expect(page.getByRole('button', { name: fromLogin ? 'إنشاء حساب' : 'تسجيل الدخول', exact: true })).toBeEnabled();
    expect(await page.evaluate(() => localStorage.getItem('cary_auth_session_v1'))).toBeNull();
  });
}

test('a delayed login cannot finish a newer login after leaving and returning to the form', async ({ page }) => {
  await openEnglishAccountForm(page, 'Sign in');
  const oldLogin = await deferAuthResponse(page, loginRoute, 401, providerError);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await oldLogin.started;
  await page.getByRole('button', { name: 'Create a new account' }).click();
  await page.getByRole('button', { name: 'Already have an account? Sign in' }).click();

  const currentLogin = await deferAuthResponse(page, loginRoute, 401, providerError);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await currentLogin.started;
  await page.getByTestId('ui-language-choice').getByRole('button', { name: 'العربية' }).click();
  await oldLogin.complete();

  await expect(page.locator('form')).toHaveAttribute('aria-busy', 'true');
  await expect(page.getByRole('status')).toHaveCount(0);
  await currentLogin.complete();
  await expect(page.getByRole('status')).toContainText('تعذر تسجيل الدخول');
  await expect(page.locator('form')).toHaveAttribute('aria-busy', 'false');
});

test('a current signup confirmation appears in the language selected while waiting', async ({ page }) => {
  await openEnglishAccountForm(page, 'Create an account');
  const signup = await deferAuthResponse(page, signupRoute, 200, { user: testSession.user });
  await page.getByRole('button', { name: 'Create an account', exact: true }).click();
  await signup.started;
  await page.getByTestId('ui-language-choice').getByRole('button', { name: 'العربية' }).click();
  await signup.complete();

  await expect(page.getByRole('heading', { name: 'مرحباً بعودتك' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('تم إنشاء الحساب. أكّد بريدك الإلكتروني ثم سجّل الدخول.');
  await expect(page.getByLabel('البريد الإلكتروني')).toHaveValue(testEmail);
  await expect(page.getByLabel('كلمة المرور')).toBeEmpty();
  await page.getByTestId('ui-language-choice').getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('status')).toHaveText('Account created. Confirm your email, then sign in.');
});

test('closing the account gate discards a pending login even after reopening it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cary_onboarding_v2_complete', 'true'));
  await page.goto('/');
  await page.getByTestId('ui-language-choice').getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: /^Start on this device/ }).click();
  const accountButton = page.getByRole('button', { name: 'Open account' });
  await accountButton.click();
  await page.getByRole('button', { name: /^Sign in/ }).click();
  await page.getByLabel('Email address').fill(testEmail);
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  const login = await deferAuthResponse(page, loginRoute, 200, testSession);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await login.started;

  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await accountButton.click();
  await page.getByRole('button', { name: /^Sign in/ }).click();
  await login.complete();

  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem('cary_auth_session_v1'))).toBeNull();
});

test('a current login still persists its session after a language switch and reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cary_onboarding_v2_complete', 'true'));
  await page.route('**/rest/v1/cary_memory**', route => route.fulfill({ json: [] }));
  await openEnglishAccountForm(page, 'Sign in');
  const login = await deferAuthResponse(page, loginRoute, 200, {
    ...testSession,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  });
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await login.started;
  await page.getByTestId('ui-language-choice').getByRole('button', { name: 'العربية' }).click();
  await login.complete();

  const accountButton = page.getByRole('button', { name: 'فتح الحساب' });
  await expect(accountButton).toHaveText(testEmail);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(accountButton).toHaveText(testEmail);
});
