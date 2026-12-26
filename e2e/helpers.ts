import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

export const demoPassword = process.env.WOMENOVA_DEMO_PASSWORD!;
const pageOf = (scope: Page | Locator) => 'context' in scope ? scope : scope.page();
const exactly = (text: string) => new RegExp('^\\s*' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\*?\\s*$');
/** The input under a visible label. Required fields show a star that screen readers skip. */
export const field = (scope: Page | Locator, label: string) =>
  scope.locator('.field').filter({ has: pageOf(scope).locator('span', { hasText: exactly(label) }) }).locator('input, select, textarea').first();
export const section = (page: Page, name: string) => page.locator('section.panel').filter({ has: page.getByRole('heading', { name, exact: true }) });
/** Presses a button with the keyboard, so every flow is also checked without a mouse. */
export async function press(scope: Page | Locator, name: string | RegExp) {
  await pageOf(scope).bringToFront();
  await scope.getByRole('button', { name, exact: true }).press('Enter');
}
export async function confirm(scope: Page | Locator, name: string) {
  await press(scope, name);
  await press(pageOf(scope).getByRole('dialog'), name);
}
export async function open(scope: Page | Locator, name: string) {
  await scope.locator('summary').filter({ hasText: exactly(name) }).first().press('Enter');
}
export async function signIn(page: Page, email: string, password = demoPassword) {
  await page.goto('/signin');
  await field(page, 'Email or phone number').fill(email);
  await field(page, 'Password').fill(password);
  await press(page, 'Sign in');
  await expect(page).toHaveURL(/\/workspace$/);
}
/** The newest code emailed to this address. */
export async function emailedCode(email: string) {
  const file = join(process.env.WOMENOVA_E2E_INBOX!, email);
  await expect.poll(() => existsSync(file), { message: 'No code was sent to ' + email }).toBe(true);
  return readFileSync(file, 'utf8');
}
/** Sends the finished sign-up form and enters the emailed code. */
export async function createAccount(page: Page, email: string) {
  await press(page, 'Create account');
  await expect(page.getByRole('heading', { name: 'Enter your code', level: 1 })).toBeVisible();
  await field(page, 'Code from the email').fill(await emailedCode(email));
  await press(page, 'Confirm code');
}
export async function noOverflow(page: Page) {
  const screen = new URL(page.url()).pathname + ' at ' + page.viewportSize()?.width + 'px';
  await expect.poll(() => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth), { message: 'Horizontal overflow on ' + screen }).toBeLessThanOrEqual(1);
}
/** Collects script errors, so a page that looks fine but fails in the background still fails the test. */
export function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of (400|401|403|404|409)|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}
