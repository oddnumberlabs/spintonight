'use strict';
/**
 * Dependency-free checks of the v1.2.2 spin motion profile and landing math.
 * Evaluates the real constants and spinProgress() from index.html. Node 18+.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.resolve(__dirname,'..','index.html'),'utf8');
const block=html.match(/const SPIN_MS=[\s\S]*?\nconst REVEAL_WAIT_MS=\d+,REVEAL_FADE_MS=\d+;/);
assert(block,'Spin profile block not found in index.html');
const context={};
vm.createContext(context);
vm.runInContext(block[0]+'\nthis.api={SPIN_MS,SPIN_FULL_TURNS,spinProgress,REVEAL_WAIT_MS,REVEAL_FADE_MS};',context);
const {SPIN_MS,SPIN_FULL_TURNS,spinProgress,REVEAL_WAIT_MS,REVEAL_FADE_MS}=context.api;
const TAU=2*Math.PI;
const results=[];
function check(name,fn){fn();results.push(name);}

check('duration is about 4.5 seconds',()=>{
  assert(SPIN_MS>=4300&&SPIN_MS<=4700,'SPIN_MS='+SPIN_MS);
  assert.equal(spinProgress(0),0);assert.equal(spinProgress(SPIN_MS),1);assert.equal(spinProgress(SPIN_MS+500),1);
});
check('progress is continuous and never goes backwards',()=>{
  let last=0;
  for(let ms=0;ms<=SPIN_MS;ms+=1){const p=spinProgress(ms);assert(p>=last-1e-12,'backwards at '+ms);assert(p-last<0.002,'jump at '+ms);last=p;}
});
const speed=ms=>(spinProgress(ms+1)-spinProgress(ms))*1000; // fraction of the trip per second
check('noticeable acceleration from rest',()=>{
  assert(speed(0)<0.02,'starts from rest');
  assert(speed(100)<speed(300)&&speed(300)<speed(550),'speed rises during the first 0.6s');
  const peak=Math.max(...Array.from({length:SPIN_MS},(_,ms)=>speed(ms)));
  assert(speed(650)>=peak*.99,'full speed is reached by about 0.65s');
});
check('gradual deceleration to a stop',()=>{
  const peak=Math.max(...Array.from({length:SPIN_MS},(_,ms)=>speed(ms)));
  for(let ms=2000;ms<SPIN_MS-1;ms+=50)assert(speed(ms+50)<=speed(ms)+1e-9,'slows down steadily');
  assert(speed(SPIN_MS-500)<peak*.05,'nearly stopped in the last 0.5s');
  assert(speed(3250)>peak*.15,'still visibly turning 1.25s before the end');
});
// Per-frame movement at 30 and 60 fps, worst case: 12 items and a 3-turn trip.
function worstStep(fps,turns,phase){
  const delta=turns*TAU,dt=1000/fps;let max=0;
  for(let t=phase;t<SPIN_MS;t+=dt){const step=delta*(spinProgress(Math.min(t+dt,SPIN_MS))-spinProgress(t));if(step>max)max=step;}
  return max;
}
check('initial and peak speed are moderate (at most 1.3 turns per second)',()=>{
  const peakRevPerSec=Math.max(...Array.from({length:SPIN_MS},(_,ms)=>speed(ms)))*(SPIN_FULL_TURNS+1);
  assert(peakRevPerSec<=1.3,'peak '+peakRevPerSec.toFixed(2)+' rev/s');
});
for(const [fps,limit] of [[60,.25],[30,.5]]){
  check(`at ${fps} fps no frame moves more than ${limit*100}% of a 12-item segment`,()=>{
    for(const phase of [0,5,11,16,23,29]){
      for(const extra of [0,.25,.5,.75,.999]){
        const step=worstStep(fps,SPIN_FULL_TURNS+extra,phase),segment=TAU/12;
        assert(step<=segment*limit,`${fps}fps phase ${phase} turns ${SPIN_FULL_TURNS+extra}: ${(step/segment*100).toFixed(1)}% of a segment`);
      }
    }
  });
}
check('the same profile completes in the same time at 30 and 60 fps',()=>{
  for(const fps of [30,60]){const dt=1000/fps;let t=0,frames=0;while(spinProgress(t)<1){t+=dt;frames++;}
    assert(t>=SPIN_MS-1&&t<SPIN_MS+dt+1,fps+'fps ends at '+t.toFixed(1));}
});
check('whole turns never change the landing angle (fairness preserved)',()=>{
  let seed=7;const rand=()=>((seed=(seed*16807)%2147483647)-1)/2147483646;
  for(let k=0;k<20000;k++){
    const n=1+Math.floor(rand()*12),step=TAU/n,chosen=Math.floor(rand()*n),offset=(rand()-.5)*step*.65;
    const target=(((-chosen*step+offset)%TAU)+TAU)%TAU,start=rand()*40;
    const current=((start%TAU)+TAU)%TAU,delta=TAU*SPIN_FULL_TURNS+(target-current+TAU)%TAU;
    const end=start+delta*spinProgress(SPIN_MS),landed=((end%TAU)+TAU)%TAU;
    assert(Math.abs(Math.atan2(Math.sin(landed-target),Math.cos(landed-target)))<1e-9,'lands on target');
    assert.equal((Math.round(-landed/step)%n+n)%n,chosen,'segment under the pointer is the chosen one');
    assert(delta>=SPIN_FULL_TURNS*TAU&&delta<(SPIN_FULL_TURNS+1)*TAU,'trip is 2 to 3 turns');
  }
});
check('Reduce Motion reveal is between 1.0 and 1.5 seconds',()=>{
  const total=REVEAL_WAIT_MS+REVEAL_FADE_MS;assert(total>=1000&&total<=1500,'reveal '+total+'ms');
});
results.forEach(name=>console.log('PASS: '+name));
console.log('PASS: animation profile ('+results.length+' checks).');
