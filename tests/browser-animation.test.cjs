'use strict';
/**
 * v1.2.2 spin animation checks in a real browser engine (Playwright).
 *   npm run test:animation            # Chromium
 *   npm run test:animation:webkit     # Playwright WebKit (npx playwright install webkit)
 * Covers native, simulated 30 fps and simulated 60 fps frame timing, Reduce Motion,
 * spinning from different scroll positions, small and landscape viewports, duplicate
 * presses, press feedback and landing accuracy (pixel under the pointer = announced winner).
 * This is not a substitute for testing on a physical iPhone with Safari.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const playwright=require('playwright');
const {spinScenario}=require('./spin-scenario.cjs');
const engine=(process.argv[2]||process.env.BROWSER||'chromium').toLowerCase();
assert(['chromium','webkit'].includes(engine),'Use chromium or webkit');
const html=fs.readFileSync(path.resolve(__dirname,'..','index.html'));
const server=http.createServer((req,res)=>{
  if(req.url==='/'||req.url==='/index.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html);}
  else{res.writeHead(404);res.end();}
});
const viewports=[[320,568],[375,667],[390,844],[844,390],[768,1024],[1280,900]];
const twelve=['Try a brand new restaurant downtown','Movie marathon night','Coffee & a long walk','Play pickleball','Cook something new','Board game night','Explore a new spot','Dessert run','Concert night','Karaoke night','Escape room & dinner','Sunset picnic'];
const report=[];
function checkSpin(r,{reduced,fps,label}){
  const name=label+' → ';
  assert.equal(r.label,reduced?'Choosing…':'Spinning…',name+'immediate button feedback');
  assert.equal(r.resultTitle,reduced?'Choosing…':'Spinning…',name+'immediate announced feedback');
  assert.equal(r.busy,'true',name+'button is busy while spinning');
  assert.equal(r.historyAdded,1,name+'a second press during the spin is ignored');
  assert.equal(r.winner,r.underPointer,name+'segment under the pointer is the announced winner');
  assert.equal(r.pixelName,r.winner,name+'pixel under the pointer is the winner colour');
  assert(r.focusOnSpin,name+'focus stays on Spin');
  if(reduced){
    assert.equal(r.firstMove,null,name+'Reduce Motion never rotates the wheel');
    assert(r.tapToWinnerMs>=850&&r.tapToWinnerMs<=1700,name+'reveal time '+r.tapToWinnerMs);
    const v=r.viewAtWinner;
    assert(v.pointerVisible&&v.ratio>=Math.min(.75,v.achievable-.02),name+'wheel brought into view for the reveal '+JSON.stringify(v));
  }else{
    assert(r.firstMove,name+'wheel moved');
    const v=r.firstMove.view;
    assert(v.pointerVisible,name+'pointer visible when the wheel starts turning '+JSON.stringify(v));
    assert(v.ratio>=Math.min(.75,v.achievable-.02),name+'wheel visible when it starts turning '+JSON.stringify(v));
    assert(r.spinMs>=4400&&r.spinMs<=4950,name+'duration '+r.spinMs);
    assert.equal(r.backwards,0,name+'never turns backwards');
    const limit=fps===60?30:50;
    assert(r.maxStepPctOfSegment<=limit,name+'max step '+r.maxStepPctOfSegment+'% of a segment (limit '+limit+'%)');
  }
}
async function newPage(browser,w,h,{reduced=false}={}){
  const mobile=w<700;
  const context=await browser.newContext({viewport:{width:w,height:h},reducedMotion:reduced?'reduce':'no-preference',hasTouch:mobile,isMobile:mobile&&engine!=='firefox',deviceScaleFactor:mobile?3:1});
  const page=await context.newPage();
  page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));
  return {context,page};
}
async function run(){
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url='http://127.0.0.1:'+server.address().port+'/';
  const browser=await playwright[engine].launch({headless:true});
  try{
    for(const [w,h] of viewports){
      const cases=[
        {label:`${w}×${h} native fps, top`,fps:'native',scroll:'top'},
        {label:`${w}×${h} 30 fps, from Add form`,fps:30,scroll:'add'},
        {label:`${w}×${h} 60 fps, from history`,fps:60,scroll:'history'},
        {label:`${w}×${h} Reduce Motion, from Add form`,fps:'native',scroll:'add',reduced:true}
      ];
      // ST-001: the wheel must be in view before it turns, even when scroll events or smooth scrolling misbehave.
      if(w<700&&h>w)for(const interfere of ['staleScrollend','smoothIgnored','midScroll'])
        cases.push({label:`${w}×${h} 30 fps, from Add form, ${interfere}`,fps:30,scroll:'add',interfere});
      for(const c of cases){
        const {context,page}=await newPage(browser,w,h,{reduced:c.reduced});
        await page.goto(url);
        const [r]=await page.evaluate(spinScenario,{fps:c.fps,scroll:c.scroll,interfere:c.interfere||null});
        checkSpin(r,c);
        assert.deepEqual(page.errors,[],c.label+' runtime errors');
        report.push({case:c.label,spinMs:r.spinMs,tapToWinnerMs:r.tapToWinnerMs,maxStepPct:r.maxStepPctOfSegment,maxFrameGapMs:r.maxFrameGapMs,startView:r.firstMove?r.firstMove.view:r.viewAtWinner,winner:r.winner});
        await context.close();
      }
      console.log('PASS: '+engine+' '+w+'×'+h);
    }
    // Landing accuracy: many spins through the real animation code with a fast-forwarded frame clock.
    for(const setup of [{label:'12 items',list:twelve},{label:'9 default items'},{label:'budget filter',filters:{budget:'low'}}]){
      const {context,page}=await newPage(browser,1280,900);
      await page.goto(url);
      if(setup.list||setup.filters){
        await page.evaluate(s=>localStorage.setItem('oddnumberlabs.spintonight',JSON.stringify({mode:'anything',lists:s.list?{anything:s.list}:undefined,filters:s.filters})),setup);
        await page.reload();
      }
      const runs=await page.evaluate(spinScenario,{fast:true,spins:300,doublePress:false});
      const n=runs[0].n,counts={};let mismatches=0;
      for(const r of runs){counts[r.winner]=(counts[r.winner]||0)+1;if(r.winner!==r.underPointer||r.winner!==r.pixelName)mismatches++;}
      assert.equal(mismatches,0,setup.label+': every spin lands on the announced winner');
      assert.equal(Object.keys(counts).length,n,setup.label+': every eligible activity can win');
      const expected=runs.length/n,chi=Object.values(counts).reduce((s,c)=>s+(c-expected)**2/expected,0);
      // Chi-square critical value at p=0.001 for up to 11 degrees of freedom is 31.3.
      assert(chi<31.3,setup.label+': distribution consistent with equal odds (chi²='+chi.toFixed(1)+')');
      report.push({case:'accuracy '+setup.label,spins:runs.length,eligible:n,mismatches,chiSquare:+chi.toFixed(1)});
      assert.deepEqual(page.errors,[],setup.label+' runtime errors');
      await context.close();
      console.log('PASS: '+engine+' landing accuracy, '+setup.label);
    }
    // Press feedback and keyboard activation on a phone-sized touch viewport.
    {
      const {context,page}=await newPage(browser,375,667);
      await page.goto(url);
      const spin=page.locator('#spin');
      await spin.dispatchEvent('pointerdown');assert.equal(await spin.evaluate(n=>n.classList.contains('is-pressed')),true,'pressed style on touch down');
      await spin.dispatchEvent('pointerup');assert.equal(await spin.evaluate(n=>n.classList.contains('is-pressed')),false,'pressed style removed on release');
      await spin.focus();await page.keyboard.press('Enter');
      assert.equal(await page.locator('#spin-label').textContent(),'Spinning…');
      assert.equal(await spin.evaluate(n=>n.classList.contains('is-spinning')),true,'spinning style while turning');
      await spin.dispatchEvent('pointerdown');assert.equal(await spin.evaluate(n=>n.classList.contains('is-pressed')),false,'no pressed style while busy');
      await page.keyboard.press('Space');
      await page.locator('#result.winner').waitFor({timeout:8000});
      assert.equal(await page.locator('#history-list .historyrow').count(),1,'keyboard repeat during a spin is ignored');
      assert.equal(await spin.evaluate(n=>document.activeElement===n),true,'focus stays on Spin');
      assert.equal(await page.locator('#dock-title').textContent(),await page.locator('#result-title').textContent());
      assert.deepEqual(page.errors,[]);
      await context.close();
      console.log('PASS: '+engine+' press feedback and keyboard');
    }
    fs.mkdirSync(path.resolve(__dirname,'..','test-results'),{recursive:true});
    fs.writeFileSync(path.resolve(__dirname,'..','test-results','animation-'+engine+'.json'),JSON.stringify(report,null,1));
    console.log('PASS: '+engine+' spin animation suite ('+report.length+' measured cases).');
  }finally{
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
