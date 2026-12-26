import { expect, test } from '@playwright/test';
import { field, press, section, signIn } from './helpers.ts';

test('the welcome page is simple, the marketplace needs an account, and discovery finds a product', async ({ page }) => {
  await page.goto('/');
  const entry = page.getByRole('navigation', { name: 'Choose your role' });
  await expect(entry.getByRole('link')).toHaveCount(3);
  await expect(page.getByRole('link', { name: /Marketplace|Research|How it works|Admin/ })).toHaveCount(0);
  await expect(page.getByText(/hackathon|HackRush|Tech4Bharat|@womenova\.demo|Try the demo/i)).toHaveCount(0);
  await entry.getByRole('link', { name: /^SHG Member/ }).press('Enter');
  await expect(page).toHaveURL(/\/signin\?role=member$/);
  await page.getByRole('link', { name: 'Create an account', exact: true }).press('Enter');
  await expect(page.getByRole('button', { name: 'SHG Member', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/marketplace');
  await expect(page).toHaveURL(/\/signin$/);
  await field(page, 'Email or phone number').fill('buyer@womenova.demo');
  await field(page, 'Password').fill('not the right password');
  await press(page, 'Sign in');
  await expect(page.getByRole('alert')).toHaveText('Email, phone number or password is incorrect.');
  await field(page, 'Password').fill(process.env.WOMENOVA_DEMO_PASSWORD!);
  await press(page, 'Sign in');
  await expect(page).toHaveURL(/\/workspace\/marketplace$/);
  await press(page, 'AI discovery');
  await field(page, 'Ask the assistant').fill('Find 500 jute bags');
  await press(page, 'Submit');
  const result = page.locator('.assistant-result');
  await expect(result.getByText(/Calculated from your records/)).toBeVisible();
  await result.getByRole('link', { name: 'Handcrafted jute totes', exact: true }).press('Enter');
  await page.getByRole('link', { name: 'Gulmohar Collective', exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Gulmohar Collective', level: 1 })).toBeVisible();
});
const roles = {
  buyer: ['Marketplace', 'My orders', 'Payments', 'Profile'],
  leader: ['Orders', 'Members', 'Products', 'Inventory', 'Digital Twin', 'Quality', 'Finance', 'Trust Ledger', 'Settings'],
  member: ['Work', 'Earnings', 'Profile', 'My group'],
};
for (const [role, links] of Object.entries(roles)) test('every ' + role + ' screen opens from the menu, and other roles’ screens stay closed', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 920 } }), desk = await context.newPage();
  await signIn(desk, role + '@womenova.demo');
  await desk.goto('/workspace/' + (role === 'buyer' ? 'finance' : 'marketplace'));
  await expect(desk.getByRole('heading', { name: 'Access restricted', exact: true })).toBeVisible();
  const menu = desk.getByRole('navigation', { name: 'Workspace navigation' });
  for (const link of links) {
    await menu.getByRole('link', { name: link, exact: true }).press('Enter');
    await expect(desk.getByRole('heading', { name: link, level: 1, exact: true })).toBeVisible();
  }
  await desk.getByRole('link', { name: 'Assistant', exact: true }).press('Enter');
  await expect(desk.getByRole('heading', { name: 'Voice and text assistant', level: 1 })).toBeVisible();
  await desk.getByRole('link', { name: /^Notifications/ }).press('Enter');
  await expect(desk.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible();
  const read = desk.getByRole('button', { name: 'Mark all read', exact: true });
  if (await read.isVisible()) { await read.press('Enter'); await expect(desk.getByRole('link', { name: 'Notifications', exact: true })).toBeVisible(); }
  if (role === 'leader') {
    await desk.goto('/workspace');
    await press(section(desk, 'Operations summary'), 'Summarise');
    await expect(section(desk, 'Operations summary').getByText(/Calculated from your records/)).toBeVisible();
  }
  await press(desk, 'Sign out');
  await expect(desk).toHaveURL(/\/signin$/);
  await desk.goto('/workspace');
  await expect(desk).toHaveURL(/\/signin$/);
  await context.close();
});
