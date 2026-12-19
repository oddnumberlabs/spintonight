'use strict';
/**
 * Optional Linux check of the spin animation in WebKitGTK (the WebKit engine) through its
 * WebDriver, for machines where Playwright's own WebKit build cannot be downloaded.
 * Dependency-free (Node 18+ fetch). Requires: WebKitWebDriver, MiniBrowser and a display.
 *   sudo apt-get install webkit2gtk-driver xvfb
 *   xvfb-run -a npm run test:webkitgtk
 * Reduce Motion: runs once with the real media query when GTK animations are disabled
 * (GTK_SETTINGS below), and once with the app's matchMedia call answered as "reduce".
 * WebKitGTK is not Safari: this does not replace testing on a physical iPhone.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const {spawn}=require('node:child_process');
const {spinScenario}=require('./spin-scenario.cjs');
const driverPath=process.env.WEBKIT_WEBDRIVER||'/usr/bin/WebKitWebDriver';
const browserPath=process.env.WEBKIT_MINIBROWSER||'/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const html=fs.readFileSync(path.resolve(__dirname,'..','index.html'));
const server=http.createServer((req,res)=>{
  if(req.url==='/'||req.url==='/index.html'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html);}
  else{res.writeHead(404);res.end();}
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function startDriver(port,env){
  const proc=spawn(driverPath,['--port='+port],{env,stdio:'ignore'});
  for(let i=0;i<50;i++){try{const r=await fetch(`http://127.0.0.1:${port}/status`);if(r.ok)return proc;}catch{}await sleep(100);}
  proc.kill();throw new Error('WebKitWebDriver did not start');
}
function client(port){
  let id=null;
  const call=async(method,url,body)=>{
    const r=await fetch(`http://127.0.0.1:${port}/session${id?'/'+id:''}${url}`,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const j=await r.json();if(j.value&&j.value.error)throw new Error(j.value.error+': '+j.value.message);return j.value;
  };
  return {
    async open(){const v=await call('POST','',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary:browserPath,args:['--automation']}}}});id=v.sessionId;
      await call('POST','/timeouts',{script:180000,pageLoad:30000});},
    go:url=>call('POST','/url',{url}),
    exec:(script,args=[])=>call('POST','/execute/sync',{script,args}),
    async run(fn,arg){return call('POST','/execute/async',{script:`const f=(${fn.toString()});const done=arguments[arguments.length-1];f(arguments[0]).then(done,e=>done({error:String(e&&e.stack||e)}));`,args:[arg]});},
    async size(w,h){
      await call('POST','/window/rect',{width:w,height:h});
      for(let k=0;k<3;k++){const [iw,ih]=await call('POST','/execute/sync',{script:'return [innerWidth,innerHeight]',args:[]});
        if(iw===w&&ih===h)return;const rect=await call('GET','/window/rect');
        await call('POST','/window/rect',{width:rect.width+(w-iw),height:rect.height+(h-ih)});}
      return call('POST','/execute/sync',{script:'return [innerWidth,innerHeight]',args:[]});
    },
    close:()=>call('DELETE','')
  };
}
async function session(port,env,fn){
  const proc=await startDriver(port,env);const c=client(port);
  try{await c.open();return await fn(c);}finally{try{await c.close();}catch{}proc.kill();}
}
async function run(){
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url='http://127.0.0.1:'+server.address().port+'/';
  const results=[];
  const base=Object.assign({},process.env);
  try{
    // Normal motion: native, simulated 30 and 60 fps, from several scroll positions and sizes.
    await session(4471,base,async c=>{
      const ua=await (async()=>{await c.go(url);return c.exec('return navigator.userAgent');})();
      console.log('Engine: '+ua);
      for(const [w,h] of [[320,568],[375,667],[390,844],[844,390],[1280,900]]){
        const cfgs=[{fps:'native',scroll:'top'},{fps:30,scroll:'add'},{fps:60,scroll:'history'},{fps:'native',scroll:'add',forceReduced:true}];
        // ST-001: the wheel must be in view before it turns, even when scroll events or smooth scrolling misbehave.
        if(w<700&&h>w)for(const interfere of ['staleScrollend','smoothIgnored','midScroll'])cfgs.push({fps:30,scroll:'add',interfere});
        for(const cfg of cfgs){
          await c.go(url);await c.exec('localStorage.clear()');await c.go(url);
          const size=await c.size(w,h);
          const [r]=await c.run(spinScenario,cfg);
          assert(!r.error,r.error);
          const label=`${w}×${h} ${cfg.forceReduced?'Reduce Motion (simulated)':cfg.fps+' fps'} from ${cfg.scroll}${cfg.interfere?', '+cfg.interfere:''}`;
          assert.equal(r.label,cfg.forceReduced?'Choosing…':'Spinning…',label);
          assert.equal(r.historyAdded,1,label+' duplicate press ignored');
          assert.equal(r.winner,r.underPointer,label+' lands on the announced winner');
          assert.equal(r.pixelName,r.winner,label+' pixel under the pointer');
          if(cfg.forceReduced){assert.equal(r.firstMove,null,label+' no rotation');assert(r.tapToWinnerMs>=850&&r.tapToWinnerMs<=1700,label+' reveal '+r.tapToWinnerMs);}
          else{
            const v=r.firstMove.view;
            assert(v.pointerVisible&&v.ratio>=Math.min(.75,v.achievable-.02),label+' wheel in view '+JSON.stringify(v));
            assert(r.spinMs>=4400&&r.spinMs<=5000,label+' duration '+r.spinMs);
            assert.equal(r.backwards,0,label+' never backwards');
            assert(r.maxStepPctOfSegment<=(cfg.fps===60?30:50),label+' step '+r.maxStepPctOfSegment+'%');
          }
          results.push({case:label,viewport:size||[w,h],spinMs:r.spinMs,tapToWinnerMs:r.tapToWinnerMs,maxStepPct:r.maxStepPctOfSegment,maxFrameGapMs:r.maxFrameGapMs,startView:r.firstMove?r.firstMove.view:r.viewAtWinner});
          console.log('PASS: webkitgtk '+label);
        }
      }
      // Landing accuracy through the real animation code with a fast-forwarded frame clock.
      await c.go(url);await c.size(1280,900);
      const runs=await c.run(spinScenario,{fast:true,spins:300,doublePress:false});
      const bad=runs.filter(r=>r.winner!==r.underPointer||r.winner!==r.pixelName).length;
      assert.equal(bad,0,'webkitgtk landing accuracy');
      results.push({case:'accuracy 9 default items',spins:runs.length,mismatches:bad});
      console.log('PASS: webkitgtk landing accuracy (300 spins)');
    });
    // Real prefers-reduced-motion: WebKitGTK reports "reduce" when GTK animations are disabled.
    const cfgDir=fs.mkdtempSync(path.join(os.tmpdir(),'gtk-'));fs.mkdirSync(path.join(cfgDir,'gtk-3.0'));
    fs.writeFileSync(path.join(cfgDir,'gtk-3.0','settings.ini'),'[Settings]\ngtk-enable-animations=false\n');
    await session(4472,Object.assign({},base,{XDG_CONFIG_HOME:cfgDir}),async c=>{
      await c.go(url);await c.size(375,667);
      const reduced=await c.exec("return matchMedia('(prefers-reduced-motion: reduce)').matches");
      if(!reduced){console.log('SKIP: GTK did not report prefers-reduced-motion here; the simulated Reduce Motion run above still applies.');results.push({case:'real Reduce Motion',skipped:true});return;}
      const [r]=await c.run(spinScenario,{fps:'native',scroll:'add'});
      assert.equal(r.label,'Choosing…');assert.equal(r.firstMove,null,'no rotation');assert.equal(r.winner,r.pixelName);
      assert(r.tapToWinnerMs>=850&&r.tapToWinnerMs<=1700,'reveal '+r.tapToWinnerMs);
      results.push({case:'375×667 real Reduce Motion from add',tapToWinnerMs:r.tapToWinnerMs,viewAtWinner:r.viewAtWinner});
      console.log('PASS: webkitgtk real prefers-reduced-motion');
    });
    fs.mkdirSync(path.resolve(__dirname,'..','test-results'),{recursive:true});
    fs.writeFileSync(path.resolve(__dirname,'..','test-results','animation-webkitgtk.json'),JSON.stringify(results,null,1));
    console.log('PASS: WebKitGTK spin animation suite ('+results.length+' cases).');
  }finally{await new Promise(resolve=>server.close(resolve));}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
