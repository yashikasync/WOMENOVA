import { expect, test } from '@playwright/test';
import { indiaDay, inDays } from '../packages/shared/model.ts';
import { createAccount, field, noOverflow, press, section, signIn, watch } from './helpers.ts';

const widths = [320, 360, 390, 768, 1024, 1440];
test('public pages, the marketplace and every workspace screen fit phones, tablets and desktops', async ({ browser, page }) => {
  test.setTimeout(150000);
  const errors = watch(page);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 880 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Bulk orders, made together' })).toBeVisible();
    await noOverflow(page);
    await page.goto('/signin');
    await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
    await noOverflow(page);
  }
  const screens = {
    buyer: ['', 'marketplace', 'marketplace/products/prod-gulmohar', 'marketplace/groups/gulmohar', 'orders', 'payments', 'orders/demo-jute-500', 'profile', 'assistant', 'notifications'],
    leader: ['', 'orders', 'orders/demo-jute-500', 'members', 'products', 'inventory', 'twin', 'quality', 'finance', 'ledger', 'settings'],
    member: ['', 'orders', 'earnings', 'profile', 'group'],
    applicant: ['', 'group', 'group/gulmohar', 'profile'],
  };
  for (const [role, paths] of Object.entries(screens)) {
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } }), desk = await context.newPage(), problems = watch(desk);
    await signIn(desk, role + '@womenova.demo');
    for (const path of paths) {
      await desk.goto('/workspace' + (path && '/' + path));
      await expect(desk.locator('h1')).toBeVisible();
      for (const width of [320, 390, 1024]) { await desk.setViewportSize({ width, height: 860 }); await noOverflow(desk); }
    }
    expect(problems, role + ' screens').toEqual([]);
    await context.close();
  }
  expect(errors).toEqual([]);
});
test('Hindi is kept after a reload and covers the member screens', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 810 } }), member = await context.newPage();
  await signIn(member, 'gul-member-10@womenova.demo');
  await expect(member.getByRole('heading', { name: 'Hello, Sunita', exact: true })).toBeVisible();
  await expect(member.getByRole('navigation', { name: 'Member quick navigation' })).toBeVisible();
  await press(member, 'Switch to Hindi');
  await expect(member.getByRole('heading', { name: 'नमस्ते, Sunita', exact: true })).toBeVisible();
  await member.reload();
  await expect(member.getByRole('heading', { name: 'नमस्ते, Sunita', exact: true })).toBeVisible();
  await expect(member.locator('html')).toHaveAttribute('lang', 'hi');
  // Names, places and descriptions stay as people wrote them. Everything else must be Hindi. Leaders may also type their own category.
  const groups: { id: string; name: string; location: string; description: string; category: string }[] = await member.evaluate(async () => (await (await fetch('/api/v1/workspace')).json()).groups);
  const written = ['Sunita Devi', 'gul-member-10@womenova.demo', 'English', ...groups.flatMap(g => [g.name, g.location, g.description, ...(['gulmohar', 'sutra', 'roshni'].includes(g.id) ? [] : [g.category])])];
  for (const path of ['', '/orders', '/earnings', '/profile', '/group', '/assistant']) {
    await member.goto('/workspace' + path);
    await expect(member.locator('h1')).toBeVisible();
    const english = await member.evaluate(() => {
      const found = new Set<string>(), walker = document.createTreeWalker(document.querySelector('.desk-content')!, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent!.trim();
        if (/[A-Za-z]{3}/.test(text) && !/[\u0900-\u097F]/.test(text) && node.parentElement!.getClientRects().length) found.add(text);
      }
      return [...found];
    });
    expect(english.filter(text => !written.includes(text)), 'English left on /workspace' + path).toEqual([]);
  }
  await press(member, 'Switch to English');
  await context.close();
});
test('a phone request reaches the leader on a desktop, and an applicant joins after a declined request', async ({ browser }, info) => {
  const mobile = await browser.newContext({ viewport: { width: 390, height: 820 } }), desktop = await browser.newContext({ viewport: { width: 1440, height: 950 } }), third = await browser.newContext({ viewport: { width: 360, height: 820 } });
  const buyer = await mobile.newPage(), leader = await desktop.newPage(), applicant = await third.newPage();
  const address = 'Fictional cross-device address ' + info.project.name, name = 'Browser Applicant ' + info.project.name;
  await signIn(buyer, 'buyer@womenova.demo');
  await buyer.goto('/products/prod-gulmohar');
  await field(buyer, 'Delivery date').fill(inDays(indiaDay(), 25));
  await field(buyer, 'Delivery address').fill(address);
  await press(buyer, 'Send request');
  await expect(buyer).toHaveURL(/\/workspace\/orders\/[a-z0-9-]+$/);
  await expect(section(buyer, 'Your request').getByText(address)).toBeVisible();
  await noOverflow(buyer);
  await signIn(leader, 'leader@womenova.demo');
  await expect(section(leader, 'Needs your attention').getByText(/new request for 50 units/).first()).toBeVisible();
  await leader.goto(buyer.url());
  await expect(leader.getByRole('heading', { name: 'Promise Engine' })).toBeVisible();
  await press(leader, 'Request');
  await expect(section(leader, 'Buyer request').getByText(address)).toBeVisible();

  await applicant.goto('/signin');
  await applicant.getByRole('link', { name: 'Create an account', exact: true }).press('Enter');
  await press(applicant.getByRole('group', { name: 'Account role' }), 'SHG Member');
  await field(applicant, 'Name').fill(name);
  await field(applicant, 'Email').fill('browser-' + info.project.name + '@example.test');
  await field(applicant, 'Password').fill('FictionalTest!26');
  await createAccount(applicant, 'browser-' + info.project.name + '@example.test');
  await expect(applicant.getByRole('heading', { name: 'Hello, Browser', level: 1 })).toBeVisible();
  await applicant.goto('/workspace/earnings');
  await expect(applicant.getByRole('heading', { name: 'Join a group to continue' })).toBeVisible();
  await applicant.goto('/workspace/group');
  await applicant.getByRole('link', { name: 'Gulmohar Collective', exact: true }).press('Enter');
  await expect(applicant.getByRole('heading', { name: 'Gulmohar Collective', level: 1 })).toBeVisible();
  await press(applicant, 'Apply to join');
  await expect(applicant.getByText('Application pending')).toBeVisible();
  await leader.goto('/workspace/members');
  const request = section(leader, 'Membership requests').getByRole('article', { name });
  await request.locator('summary').press('Enter');
  await field(request, 'Reason').fill('A later application is welcome.');
  await press(request, 'Decline request');
  await expect(request).toHaveCount(0);
  await applicant.goto('/workspace/group');
  const card = applicant.locator('section.panel').filter({ has: applicant.getByRole('link', { name: 'Gulmohar Collective', exact: true }) });
  await expect(card.getByText('Not accepted')).toBeVisible();
  await expect(card.getByText('A later application is welcome.')).toBeVisible();
  await press(card, 'Apply again');
  await expect(card.getByText('Application pending')).toBeVisible();
  await leader.reload();
  await press(request, 'Approve');
  await expect(section(leader, 'Members and skills').getByText(name)).toBeVisible();
  await applicant.reload();
  await expect(applicant.getByRole('heading', { name: 'My group', level: 1 })).toBeVisible();
  await Promise.all([desktop.close(), mobile.close(), third.close()]);
});
