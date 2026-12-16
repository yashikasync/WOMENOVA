import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { demoPassword, indiaDay, inDays } from '../packages/shared/model.ts';

async function signIn(page:Page,email:string,password=demoPassword) {
  await page.goto('/signin');
  await page.getByLabel('Email',{exact:true}).fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page).toHaveURL(/\/workspace$/);
}
async function noOverflow(page:Page) {
  await expect.poll(()=>page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-window.innerWidth)).toBeLessThanOrEqual(1);
}
test('marketplace and three workspaces fit all required widths',async({browser,page})=>{
  for(const width of [360,390,768,1024,1440]){
    await page.setViewportSize({width,height:880});
    await page.goto('/');
    await expect(page.getByRole('heading',{name:/Crafted by women/})).toBeVisible();
    await expect(page.locator('.hero-photo img')).toHaveJSProperty('complete',true);
    await noOverflow(page);
    await page.goto('/marketplace');
    await expect(page.getByRole('heading',{name:'Handcrafted jute totes'})).toBeVisible();
    await noOverflow(page);
  }
  for(const [role,headline] of [['buyer','Hello, Ananya'],['leader','Hello, Kavita'],['member','Home']] as const){
    const context=await browser.newContext({viewport:{width:360,height:800}});
    const desk=await context.newPage();
    await signIn(desk,role+'@womenova.demo');
    await expect(desk.getByRole('heading',{name:headline,exact:true})).toBeVisible();
    for(const width of [360,390,768,1024,1440]){
      await desk.setViewportSize({width,height:860});
      await noOverflow(desk);
    }
    if(role==='member'){
      await desk.setViewportSize({width:390,height:810});
      await expect(desk.getByRole('navigation',{name:'Member quick navigation'})).toBeVisible();
      await desk.getByRole('button',{name:'Switch to Hindi'}).click();
      await expect(desk.getByRole('heading',{name:'होम',exact:true})).toBeVisible();
      await desk.reload();
      await expect(desk.getByRole('heading',{name:'होम',exact:true})).toBeVisible();
      await desk.getByRole('button',{name:'Switch to English'}).click();
    }
    await context.close();
  }
});
test('mobile buyer request and desktop leader show same order; member joins across sessions',async({browser},info)=>{
  const mobile=await browser.newContext({viewport:{width:390,height:820}});
  const desktop=await browser.newContext({viewport:{width:1440,height:950}});
  const applicantContext=await browser.newContext({viewport:{width:360,height:820}});
  const buyer=await mobile.newPage(),leader=await desktop.newPage(),applicant=await applicantContext.newPage();
  await signIn(buyer,'buyer@womenova.demo');
  await buyer.goto('/products/prod-gulmohar');
  await buyer.getByLabel('Delivery date').fill(inDays(indiaDay(),25));
  await buyer.getByLabel('Delivery address').fill('Fictional cross-device address '+info.project.name);
  await buyer.getByRole('button',{name:'Send request'}).click();
  await expect(buyer).toHaveURL(/\/workspace\/orders\/[a-z0-9-]+$/);
  await expect(buyer.getByText('Fictional cross-device address '+info.project.name)).toBeVisible();
  await noOverflow(buyer);
  await signIn(leader,'leader@womenova.demo');
  await leader.goto(buyer.url());
  await expect(leader.getByText('Fictional cross-device address '+info.project.name)).toBeVisible();
  await expect(leader.getByRole('heading',{name:'Promise Engine'})).toBeVisible();
  const password='FictionalTest!26',email='browser-'+info.project.name+'@example.test';
  await applicant.goto('/signin');
  await applicant.getByRole('button',{name:'Create account'}).click();
  await applicant.getByLabel('Account role').getByRole('button',{name:'SHG Member',exact:true}).click();
  await applicant.getByLabel('Name',{exact:true}).fill('Browser Applicant '+info.project.name);
  await applicant.getByLabel('Email',{exact:true}).fill(email);
  await applicant.getByLabel('Password',{exact:true}).fill(password);
  await applicant.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(applicant.getByRole('heading',{name:'Discover groups',level:1})).toBeVisible();
  const group=applicant.locator('section.panel').filter({has:applicant.getByRole('link',{name:'Gulmohar Collective',exact:true})});
  await group.getByRole('button',{name:'Apply to join',exact:true}).click();
  await expect(group.getByText('Application pending')).toBeVisible();
  await leader.goto('/workspace/group');
  const record=leader.locator('details.record').filter({hasText:'Browser Applicant '+info.project.name});
  await record.getByRole('button',{name:'Save decision'}).click();
  await expect(record.getByText('approved',{exact:true})).toBeVisible();
  await applicant.reload();
  await expect(applicant.getByRole('heading',{name:'Home',level:1})).toBeVisible();
  await noOverflow(applicant);
  await Promise.all([desktop.close(),mobile.close(),applicantContext.close()]);
});
