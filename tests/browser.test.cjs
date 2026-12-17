'use strict';
/**
 * Real-browser smoke checks. Install dev dependencies and Chromium:
 *   npm install
 *   npx playwright install chromium
 *   npm run test:browser
 * Actual iOS Safari, VoiceOver, physical mobile keyboards and audible sound
 * still require manual device testing.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const html=fs.readFileSync(path.resolve(__dirname,'..','index.html'));
const server=http.createServer((req,res)=>{
 if(req.url==='/'||req.url==='/index.html'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  res.end(html);
 }else{res.writeHead(404);res.end();}
});
async function inViewport(locator,width,height,label){
 const r=await locator.boundingBox();
 assert(r,label+' has no rendered box');
 assert(r.x>=-1&&r.y>=-1&&r.x+r.width<=width+1&&r.y+r.height<=height+1,
  label+' must fit inside the viewport: '+JSON.stringify(r));
}
async function run(){
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const url='http://127.0.0.1:'+server.address().port+'/';
 let browser;
 try {
  browser=await chromium.launch({headless:true});
  const viewports=[[320,568],[375,667],[390,844],[844,390],[768,1024],[1280,900]];
  for(const [width,height] of viewports){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.goto(url);
   assert.equal(await page.locator('#startup-error').isVisible(),false);
   const narrow=width<=680||height<=500;
   if(narrow)await inViewport(page.locator('#spin'),width,height,'Spin button');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'No horizontal overflow at '+width);
   await page.locator('#spin').click();
   await page.locator('#result.winner').waitFor();
   const winner=await page.locator('#result-title').textContent();
   assert(winner&&winner!=='Let fate decide.');
   if(narrow){
    assert.equal(await page.locator('#dock-title').textContent(),winner);
    await inViewport(page.locator('#dock-winner'),width,height,'Sticky winner');
    await inViewport(page.locator('#spin'),width,height,'Spin after winner');
   }
   assert.equal(await page.locator('#spin').getAttribute('aria-disabled'),'false');
   assert.equal(await page.locator('#history-list .historyrow').first().locator('strong').textContent(),winner);
   assert.equal(await page.locator('#spin').evaluate(node=>document.activeElement===node),true);
   // At 375px, exercise the reported defects with a real keyboard and browser.
   if(width===375){
    await page.locator('#new-activity').fill('QA activity');
    await page.locator('#add-budget').selectOption('free');
    await page.locator('#add-duration').selectOption('short');
    await page.locator('#add-setting').selectOption('outdoor');
    await page.locator('#add-btn').click();
    await page.getByRole('button',{name:'Remove QA activity',exact:true}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#undo-delete').evaluate(node=>document.activeElement===node),true,'Remove should focus Undo directly');
    assert.equal(await page.locator('#undo-toast').isVisible(),true);
    await page.waitForTimeout(10500); // Must outlast both the old 6s timer and proposed 10s timer.
    assert.equal(await page.locator('#undo-toast').isVisible(),true,'Undo must not expire');
    assert.equal(await page.locator('#undo-delete').evaluate(node=>document.activeElement===node),true);
    await page.keyboard.press('Enter');
    await page.getByRole('button',{name:'Edit QA activity',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Edit QA activity',exact:true}).evaluate(node=>document.activeElement===node),true);
    await page.locator('#filter-toggle').click();
    await page.locator('#budget-filter').selectOption('free');
    await page.locator('#duration-filter').selectOption('short');
    await page.locator('#setting-filter').selectOption('outdoor');
    // The custom item should be eligible under all three matching estimates.
    assert.equal(await page.locator('#activities .item:not(.excluded)').filter({hasText:'QA activity'}).count(),1);
    await page.locator('#spin').click();
    await page.locator('#result.winner').waitFor();
    await inViewport(page.locator('#dock-winner'),width,height,'Filtered winner');
    // Reload preserves custom activity, filter settings, and history.
    await page.reload();
    await page.getByRole('button',{name:'Edit QA activity',exact:true}).waitFor();
    assert.equal(await page.locator('#budget-filter').inputValue(),'free');
    assert.equal(await page.locator('#duration-filter').inputValue(),'short');
    await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('#theme-toggle').textContent(),await page.locator('#theme-toggle').getAttribute('aria-label'));
    page.on('dialog',dialog=>dialog.accept());
    await page.locator('#clear-history').click();
    assert.equal(await page.locator('#history-title').evaluate(node=>document.activeElement===node),true);
    assert.equal(await page.locator('#history-list .historyrow').count(),0);
   }
   // Check the inline Undo does not overlap the Add form on desktop.
   if(width===1280){
    await page.locator('#new-activity').fill('Desktop QA');
    await page.locator('#add-btn').click();
    await page.getByRole('button',{name:'Remove Desktop QA',exact:true}).click();
    const undo=await page.locator('#undo-toast').boundingBox();
    const add=await page.locator('#addform').boundingBox();
    assert(undo&&add&&undo.y+undo.height<=add.y+1,'Inline Undo must not overlap Add controls');
    await page.locator('#undo-dismiss').click();
    assert.equal(await page.locator('#undo-toast').isVisible(),false);
   }
   assert.deepEqual(errors,[],'Browser runtime errors at '+width+'×'+height);
   console.log('PASS: '+width+'×'+height);
   await page.close();
  }
  console.log('PASS: desktop and phone-sized Chromium smoke tests.');
 }finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
 }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
