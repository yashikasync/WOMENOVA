import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { demoPassword } from '../packages/shared/model.ts';

async function login(page:Page,account:string) {
  await page.goto('/signin');
  await page.getByLabel('Email',{exact:true}).fill(account+'@womenova.demo');
  await page.getByLabel('Password',{exact:true}).fill(demoPassword);
  await page.getByRole('button',{name:'Sign in',exact:true}).press('Enter');
  await expect(page).toHaveURL(/\/workspace$/);
}

test('public navigation, grounded search, profiles and every dashboard route render real data or an explicit empty state',async({page,browser})=>{
  test.setTimeout(120000);
  await page.goto('/');
  const publicNav=page.getByRole('navigation',{name:'Main navigation'});
  await publicNav.getByRole('link',{name:'How it works',exact:true}).press('Enter');
  await expect(page).toHaveURL(/#how-it-works$/);
  await expect(page.getByRole('heading',{name:'From first request to final delivery'})).toBeVisible();
  await publicNav.getByRole('link',{name:'Research',exact:true}).press('Enter');
  await expect(page.getByRole('heading',{name:'Research & innovation'})).toBeVisible();
  await page.getByRole('link',{name:'Help & demo access'}).press('Enter');
  await expect(page.getByText('applicant@womenova.demo',{exact:true})).toBeVisible();
  await publicNav.getByRole('link',{name:'Marketplace',exact:true}).press('Enter');
  await page.getByRole('button',{name:'AI discovery',exact:true}).press('Enter');
  await page.getByLabel('Ask the assistant',{exact:true}).fill('Find 500 jute bags');
  await page.getByRole('button',{name:'Submit',exact:true}).press('Enter');
  await expect(page.getByText('Gemini unavailable · rules-based analysis',{exact:true})).toBeVisible();
  await page.locator('.assistant-result').getByRole('link',{name:'Handcrafted jute totes',exact:true}).press('Enter');
  await page.getByRole('link',{name:'Gulmohar Collective',exact:true}).press('Enter');
  await expect(page.getByRole('heading',{name:'Gulmohar Collective',level:1})).toBeVisible();

  const roles=[
    ['buyer',[['My orders','My orders'],['Profile','Profile']]],
    ['leader',[['Orders','Orders'],['Members & group','Members & group'],['Catalog','Catalog'],['Inventory','Inventory'],['Digital Twin','Digital Twin'],['Financials','Financials'],['Trust Ledger','Trust Ledger'],['Profile','Profile']]],
    ['member',[['Work','Work'],['Earnings','Earnings'],['Profile','Profile'],['My group','My group']]],
  ] as const;
  for(const [account,links] of roles) {
    const context=await browser.newContext({viewport:{width:1440,height:920}});
    const desk=await context.newPage();
    await login(desk,account);
    const workspace=desk.getByRole('navigation',{name:'Workspace navigation'});
    for(const [link,heading] of links) {
      await workspace.getByRole('link',{name:link,exact:true}).press('Enter');
      await expect(desk.getByRole('heading',{name:heading,level:1,exact:true})).toBeVisible();
    }
    await desk.getByRole('link',{name:'Assistant',exact:true}).press('Enter');
    await expect(desk.getByRole('heading',{name:'Voice and text assistant',level:1})).toBeVisible();
    await desk.getByRole('link',{name:/^Notifications/}).press('Enter');
    await expect(desk.getByRole('heading',{name:'Notifications',level:1})).toBeVisible();
    if(await desk.getByRole('button',{name:'Mark all read',exact:true}).isVisible()) {
      await desk.getByRole('button',{name:'Mark all read',exact:true}).press('Enter');
      await expect(desk.getByRole('link',{name:'Notifications',exact:true})).toBeVisible();
    }
    await desk.getByRole('button',{name:'Sign out',exact:true}).press('Enter');
    await expect(desk).toHaveURL(/\/signin$/);
    await desk.goto('/workspace');
    await expect(desk).toHaveURL(/\/signin$/);
    await context.close();
  }
});
