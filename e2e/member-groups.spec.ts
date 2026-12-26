import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createAccount, field, noOverflow, press, section, signIn, watch } from './helpers.ts';

const tile = (page: Page, name: string) => page.getByRole('article', { name, exact: true });
const card = (page: Page, name: string) => page.locator('section.find-card').filter({ has: page.getByRole('link', { name, exact: true }) });
async function openHome(page: Page) { await page.goto('/workspace'); await expect(page.getByRole('heading', { name: /^Hello, / })).toBeVisible(); }
async function openSearch(page: Page) { await page.goto('/workspace/group'); await expect(page.getByRole('heading', { name: 'Find a group', level: 1 })).toBeVisible(); }
async function fits(page: Page) {
  for (const width of [320, 390, 768, 1366]) { await page.setViewportSize({ width, height: 860 }); await noOverflow(page); }
}
test('a member explores Home, searches, applies once, joins by code and sees the same answer on both pages', async ({ browser }, info) => {
  const m = await browser.newContext({ viewport: { width: 1366, height: 860 } }), l = await browser.newContext({ viewport: { width: 1366, height: 860 } }), member = await m.newPage(), leader = await l.newPage();
  const errors = watch(member), name = 'Tara Search ' + info.project.name, email = 'tara-' + info.project.name + '@example.test';
  await test.step('Home shows photos of real groups and is not the search page', async () => {
    await member.goto('/signin');
    await member.getByRole('link', { name: 'Create an account', exact: true }).press('Enter');
    await press(member.getByRole('group', { name: 'Account role' }), 'SHG Member');
    for (const [label, value] of [['Name', name], ['Email', email], ['Password', 'FictionalTest!26'], ['Location', 'Jaipur'], ['Skills', 'Stitching']]) await field(member, label).fill(value);
    await createAccount(member, email);
    await expect(member.getByRole('heading', { name: 'Hello, Tara', level: 1 })).toBeVisible();
    for (const group of ['Gulmohar Collective', 'Sutra Kala Group', 'Roshni Makers']) {
      const photo = tile(member, group).locator('img');
      await photo.scrollIntoViewIfNeeded();
      await expect.poll(() => photo.evaluate((x: HTMLImageElement) => x.naturalWidth)).toBeGreaterThan(300);
      await expect(tile(member, group).getByRole('button', { name: 'Apply to join' })).toBeVisible();
    }
    await expect(member.getByRole('region', { name: 'Recommended for you' }).getByText('Needs your skill: Stitching · Near you in Jaipur')).toBeVisible();
    await expect(member.getByText('Join with code')).toHaveCount(0);
    await expect(member.getByText('Filter by location')).toHaveCount(0);
    await fits(member);
  });
  await test.step('location, category and skill filters use the saved groups', async () => {
    await openSearch(member);
    await expect(member.locator('.group-tile')).toHaveCount(0);
    const found = member.locator('section.find-card'), all = await found.count();
    await field(member, 'Filter by location').fill('lucknow');
    await expect(found).toHaveCount(1);
    await expect(card(member, 'Roshni Makers')).toBeVisible();
    await field(member, 'Filter by skill').selectOption('Stitching');
    await expect(member.getByText('No open groups match your filters.')).toBeVisible();
    await press(member, 'Clear filters');
    await expect(found).toHaveCount(all);
    await field(member, 'Filter by category').selectOption('Home & Living');
    await expect(card(member, 'Sutra Kala Group')).toBeVisible();
    await expect(card(member, 'Gulmohar Collective')).toHaveCount(0);
    await press(member, 'Clear filters');
    await field(member, 'Filter by skill').selectOption('Stitching');
    await expect(card(member, 'Gulmohar Collective')).toBeVisible();
    await expect(card(member, 'Roshni Makers')).toHaveCount(0);
    await press(member, 'Clear filters');
    await fits(member);
  });
  await test.step('one application per group, shown as pending on both pages', async () => {
    const gulmohar = card(member, 'Gulmohar Collective');
    await field(gulmohar, 'Message').fill('I have stitched bags for three years.');
    await press(gulmohar, 'Apply to join');
    await expect(gulmohar.getByText('Application pending', { exact: true })).toBeVisible();
    await expect(gulmohar.getByRole('button')).toHaveCount(0);
    const again = await member.evaluate(async () => (await fetch('/api/v1/groups/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ groupId: 'gulmohar', message: '' }) })).status);
    expect(again, 'The server refuses a second application').toBe(409);
    await openHome(member);
    await expect(tile(member, 'Gulmohar Collective').getByText('Application pending', { exact: true })).toBeVisible();
    await expect(tile(member, 'Gulmohar Collective').getByRole('button')).toHaveCount(0);
    await expect(member.getByText('Your application is with the group leader.')).toBeVisible();
  });
  await test.step('empty, wrong, repeated and valid join codes', async () => {
    await openSearch(member);
    const join = section(member, 'Join with code'), alert = join.getByRole('alert'), code = field(join, 'Join code');
    for (const [value, message] of [['  ', 'Enter the join code from your SHG leader.'], ['NOT-A-CODE', 'No group has this code. Check it with your SHG leader.'], ['GULMOHAR26', 'A pending application already exists.']]) {
      await code.fill(value);
      await press(join, 'Request to join');
      await expect(alert).toHaveText(message);
    }
    await code.fill('sutra26');
    await press(join, 'Request to join');
    await expect(join.getByText('Your request to join Sutra Kala Group is waiting for the leader.')).toBeVisible();
    await expect(code).toHaveValue('');
    await expect(card(member, 'Sutra Kala Group').getByText('Application pending', { exact: true })).toBeVisible();
    await openHome(member);
    await expect(tile(member, 'Sutra Kala Group').getByText('Application pending', { exact: true })).toBeVisible();
  });
  await test.step('after the leader approves, the member is joined on both pages', async () => {
    await signIn(leader, 'leader@womenova.demo');
    await leader.goto('/workspace/members');
    const request = section(leader, 'Membership requests').getByRole('article', { name });
    await expect(request.getByText('I have stitched bags for three years.')).toBeVisible();
    await press(request, 'Approve');
    await expect(section(leader, 'Members and skills').getByText(name)).toBeVisible();
    await openHome(member);
    const home = member.getByRole('region', { name: 'Your group' });
    await expect(home.getByText('Joined', { exact: true })).toBeVisible();
    await expect(home.getByRole('link', { name: 'Gulmohar Collective', exact: true })).toBeVisible();
    await expect(member.getByRole('heading', { name: 'My tasks' }).or(member.getByRole('heading', { name: 'For you today' })).first()).toBeVisible();
    await expect(member.getByRole('button', { name: /^Apply/ })).toHaveCount(0);
    await fits(member);
    await member.goto('/workspace/group');
    await expect(member.getByRole('heading', { name: 'My group', level: 1 })).toBeVisible();
    await expect(member.locator('.own-group').getByText('Joined', { exact: true })).toBeVisible();
    await expect(section(member, 'My applications').getByText('Closed', { exact: true })).toBeVisible();
    await fits(member);
  });
  expect(errors).toEqual([]);
  await Promise.all([m.close(), l.close()]);
});
test('a group photo that cannot load is replaced by an example photo', async ({ page }) => {
  await page.route('**/images/totes.webp', route => route.abort());
  await signIn(page, 'applicant@womenova.demo');
  const group = tile(page, 'Gulmohar Collective');
  await group.scrollIntoViewIfNeeded();
  await expect(group.getByText('Example photo')).toBeVisible();
  await expect(group.locator('img')).toHaveAttribute('src', '/images/tailoring.webp');
  await expect.poll(() => group.locator('img').evaluate((x: HTMLImageElement) => x.naturalWidth)).toBeGreaterThan(300);
});
