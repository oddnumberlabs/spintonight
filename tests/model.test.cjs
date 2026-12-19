'use strict';
/**
 * Dependency-free regression checks for SpinTonight's actual inline script.
 * The DOM/storage/canvas/audio are modeled; use browser.test.cjs for layout
 * and real-browser checks. Node 18+.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const source = scripts.at(-1);
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(ids.length, new Set(ids).size, 'HTML IDs must be unique');
const key = 'oddnumberlabs.spintonight';
const legacyKey = 'oddnumberlabs.spintonight.v1.1';
const fixture = {
  mode: 'INVALID',
  lists: {
    anything: [
      {name:'Restaurant', budget:'mid', duration:'two', setting:'indoor'},
      null,
      {name:'Park', budget:'free', duration:'two', setting:'outdoor'},
      {name:'Custom no budget', budget:'', duration:'hour', setting:'either'},
      {name:'Movie', budget:'low', duration:'long', setting:'indoor'}
    ]
  },
  history: [{name:'Previous spin',time:Date.now()-86400000}, {name:'😀'.repeat(64),time:Date.now()}],
  theme:'dark', sound:false, filters:{}
};
const storage = new Map([[legacyKey,JSON.stringify(fixture)]]);
let focused = null;
const audioNotes = [];
class Element {
  constructor(tag='div') {
    this.tagName=tag;
    this.children=[];
    this.attributes={};
    this.style={setProperty(k,v){this[k]=v;}};
    this.dataset={};
    this.textContent='';
    this.value='';
    this.disabled=false;
    this.hidden=false;
    this.className='';
    this.classes=new Set();
    this.classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
  }
  append(...els){this.children.push(...els);}
  replaceChildren(...els){this.children=els;}
  setAttribute(k,v){this.attributes[k]=v;}
  getAttribute(k){return this.attributes[k]??null;}
  getBoundingClientRect(){return {width:340,height:115};}
  focus(){focused=this;}
  setCustomValidity(value){this.invalidMessage=value;}
  reportValidity(){}
}
const arcCalls=[];
function makeContext(){
  // Records segment arcs (radius r-5 = 373) so tests can recover the wheel rotation per draw.
  return {font:'',globalAlpha:1,measureText:text=>({width:Array.from(text).length*17}),
    clearRect(){arcCalls.push('frame');},save(){},restore(){},translate(){},beginPath(){},
    arc(x,y,r,a,b){if(r===373)arcCalls.push([a,b]);},
    fill(){},stroke(){},moveTo(){},closePath(){},rotate(){},fillText(){}};
}
function app({reduced=true}={}) {
  const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
  const canvas=makeContext();
  Object.assign(elements.wheel,{width:780,height:780,getContext:()=>canvas});
  const modes=['anything','solo','friends','date'].map(mode=>{const e=new Element('button');e.dataset.mode=mode;return e;});
  const frames=[],timers=new Map();let timer=0;
  const root=new Element(),body=new Element('body');focused=body;
  class Audio {
    constructor(){this.state='running';this.currentTime=1;this.destination={};}
    createOscillator(){return {frequency:{},connect(){},disconnect(){},start(){audioNotes.push(this.frequency.value);},stop(){}};}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
  }
  const document={documentElement:root,body,get activeElement(){return focused;},
    getElementById:id=>{assert(elements[id],id);return elements[id];},
    createElement:tag=>new Element(tag),querySelectorAll:()=>modes};
  const context={
    document,window:{AudioContext:Audio,addEventListener(){}},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    matchMedia:()=>({matches:reduced}),confirm:()=>true,
    setTimeout:(fn,delay)=>{const id=++timer;if(delay===0)fn();else timers.set(id,{fn,delay});return id;},
    clearTimeout:id=>timers.delete(id),requestAnimationFrame:fn=>frames.push(fn),Intl
  };
  vm.createContext(context);
  vm.runInContext(source,context);
  return {elements,modes,root,frames,timers,document};
}
let session=app(),e=session.elements;
const count=()=>parseInt(e['option-count'].textContent);
const stored=()=>JSON.parse(storage.get(key));
const rows=()=>e.activities.children.filter(x=>x.className.startsWith('item'));
const visibleRows=()=>rows().filter(x=>!x.className.includes('editing'));
const rowName=row=>row.children[1].children[0].textContent;
const activeNames=()=>visibleRows().filter(row=>!row.className.includes('excluded')).map(rowName);
const findRow=name=>visibleRows().find(row=>rowName(row)===name);
const filter=(field,value)=>{const select=e[field+'-filter'];select.value=value;select.onchange({target:select});};
function add(name,budget='',duration='',setting=''){
  e['new-activity'].value=name;e['add-budget'].value=budget;e['add-duration'].value=duration;e['add-setting'].value=setting;
  e.addform.onsubmit({preventDefault(){}});
}
// Runs queued animation frames (16ms apart) and timers until the app is idle.
let clock=0;
function settle(frameMs=16){
  for(let guard=0;guard<5000;guard++){
    if(session.frames.length){clock+=frameMs;session.frames.shift()(clock);continue;}
    const next=[...session.timers.entries()].sort((a,b)=>a[1].delay-b[1].delay)[0];
    if(!next)break;session.timers.delete(next[0]);next[1].fn();
  }
}
function spin(){
  const single=count()===1;
  e.spin.focus();e.spin.onclick();
  if(single){
    // One eligible activity: "Pick this activity" selects it straight away, as in v1.2.1.
    assert.equal(e.spin.getAttribute('aria-disabled'),'false');
  }else{
    // Reduce Motion (the default in this model): immediate "Choosing…" feedback, no rotation, timed reveal.
    assert.equal(e['spin-label'].textContent,'Choosing…');assert.equal(e['result-title'].textContent,'Choosing…');
    assert.equal(e.spin.getAttribute('aria-disabled'),'true');
    assert([...session.timers.values()].some(x=>x.delay===900),'Reduce Motion reveal waits 900ms');
  }
  arcCalls.length=0;settle();
  const segmentStarts=arcCalls.filter(x=>x!=='frame').map(x=>x[0].toFixed(9));
  assert(new Set(segmentStarts.filter((x,i)=>i%activeNames().length===0)).size<=1,'Reduce Motion must not rotate the wheel');
  assert.equal(e['dock-title'].textContent,e['result-title'].textContent);
  assert.equal(e['dock-winner'].hidden,false);
  assert.equal(focused,e.spin);
}
// Data migration preserves valid lists and history and saves a raw backup.
assert.equal(stored().mode,'anything');
assert.equal(count(),4);
assert.equal(stored().theme,'dark');
assert.equal(stored().history.length,2);
assert.equal(Array.from(stored().history[1].name).length,45);
assert.equal(storage.get(key+'.migration-backup.'+legacyKey),JSON.stringify(fixture));
assert.equal(storage.get(legacyKey),JSON.stringify(fixture));
assert.equal(session.root.dataset.theme,'dark');
assert(e['history-list'].children[0].children[2].textContent.startsWith('Yesterday'));
// Filters: missing and mismatching estimates, zero/one match, budget ceiling.
filter('budget','free');
assert.deepEqual(activeNames(),['Park']);
assert(e['filter-summary'].textContent.includes('1 hidden: missing budget'));
assert(findRow('Custom no budget').children[1].children[2].textContent.includes('Budget not set'));
assert(findRow('Restaurant').children[1].children[2].textContent.includes('Budget doesn’t match'));
filter('budget','mid');assert.deepEqual(activeNames(),['Restaurant','Park','Movie']);
filter('budget','high');assert.equal(count(),0);assert.equal(e.spin.getAttribute('aria-disabled'),'true');
assert.equal(e['wheel-empty'].hidden,false);
filter('budget','');filter('duration','hour');assert.deepEqual(activeNames(),['Custom no budget']);
spin();assert.equal(e['result-title'].textContent,'Custom no budget');assert(e['dock-details'].textContent.includes('30–60 min'));
e['clear-filters'].onclick();assert.equal(count(),4);assert.equal(e['dock-winner'].hidden,true);
// Reduce Motion with several items: Choosing… then a non-rotating reveal; a second press is ignored.
{const historyLength=stored().history.length;e.spin.focus();e.spin.onclick();e.spin.onclick();
 assert.equal(e['spin-label'].textContent,'Choosing…');settle();
 assert.equal(stored().history.length,historyLength+1,'Only one spin is recorded');
 assert(e.result.classes.has('winner'));assert.equal(e.confetti.children.length,0,'No confetti under Reduce Motion');
 assert.equal(e['dock-title'].textContent,e['result-title'].textContent);assert.equal(focused,e.spin);}
// Input feedback, duplicate prevention and Unicode-safe limit.
add('   ');assert(e['form-feedback'].textContent.includes('Enter an activity name'));
add('Custom activity','free','short','outdoor');assert.equal(count(),5);
assert.equal(stored().lists.anything[4].budget,'free');
assert.equal(e['add-budget'].value,'');assert.equal(focused,e['new-activity']);
add('custom ACTIVITY');assert.equal(count(),5);assert(e['form-feedback'].textContent.includes('already exists'));
add('😀'.repeat(46));assert.equal(Array.from(stored().lists.anything[5].name).length,45);assert(e['form-feedback'].textContent.includes('shortened'));
// Edit/save/cancel focus and metadata.
findRow('Custom activity').children[2].onclick();assert.equal(e.spin.getAttribute('aria-disabled'),'true');
let editor=rows()[4].children[1];editor.children[0].value='Updated custom';
const selects=editor.children[1].children.map(label=>label.children[0]);
selects[0].value='mid';selects[1].value='hour';selects[2].value='indoor';
editor.children[2].children[1].onclick();
assert.equal(focused,findRow('Updated custom').children[2]);
assert.equal(stored().lists.anything[4].name,'Updated custom');
findRow('Updated custom').children[2].onclick();editor=rows()[4].children[1];
editor.children[2].children[0].onclick();assert.equal(focused,findRow('Updated custom').children[2]);
// N2: Inline Undo is immediately focused and has no expiry.
findRow('Updated custom').children[3].onclick();
assert.equal(count(),5);assert.equal(e['undo-toast'].hidden,false);assert.equal(focused,e['undo-delete']);
assert.equal([...session.timers.values()].filter(x=>x.delay===6000||x.delay===10000).length,0,'Undo must not expire');
e['undo-delete'].onclick();assert.equal(count(),6);
assert.equal(stored().lists.anything[4].name,'Updated custom');
assert.equal(stored().lists.anything[4].duration,'hour');assert.equal(e['undo-toast'].hidden,true);
assert.equal(focused,findRow('Updated custom').children[2]);
// N6: duplicate restore and replacement warning.
findRow('Updated custom').children[3].onclick();
add('Updated custom','free','hour','outdoor');
e['undo-delete'].onclick();assert(e['undo-message'].textContent.includes('already exists'));
assert.equal(stored().lists.anything.filter(x=>x.name==='Updated custom').length,1);
findRow('Movie').children[3].onclick();
assert(e['undo-message'].textContent.includes('previous removal'));
e['undo-dismiss'].onclick();assert.equal(e['undo-toast'].hidden,true);
// Category switch retains correct undo destination.
findRow('Park').children[3].onclick();
session.modes[1].onclick();assert.equal(stored().mode,'solo');
e['undo-delete'].onclick();assert.equal(stored().mode,'anything');assert(findRow('Park'));
// Theme/sound and history focus.
e['sound-toggle'].onclick();assert.equal(stored().sound,true);
e['theme-toggle'].onclick();assert.equal(stored().theme,'light');
assert.equal(e['theme-toggle'].textContent,e['theme-toggle'].getAttribute('aria-label'));
e['clear-history'].onclick();assert.equal(stored().history.length,0);assert.equal(focused,e['history-title']);
e['filter-toggle'].onclick();assert.equal(e['filter-toggle'].getAttribute('aria-expanded'),'true');
// Reload and modeled animated spin; repeated activation must be ignored.
session=app({reduced:false});e=session.elements;
assert.equal(stored().theme,'light');assert(findRow('Updated custom'));
e.spin.focus();const historyBefore=stored().history.length;e.spin.onclick();
assert.equal(e.spin.getAttribute('aria-disabled'),'true');assert.equal(focused,e.spin);
assert(e['add-budget'].disabled);e.spin.onclick();
assert.equal(e['spin-label'].textContent,'Spinning…');assert.equal(e['result-title'].textContent,'Spinning…');
// Animated spin at a simulated 30 fps: 4.5s duration, steady motion, lands on the announced winner.
arcCalls.length=0;let frameTimes=[];
for(let time=0,guard=0;session.frames.length&&guard<400;guard++,time+=1000/30){frameTimes.push(time);session.frames.shift()(time);}
assert(frameTimes.at(-1)>=4500&&frameTimes.at(-1)<4540,'Spin lasts 4.5s at 30fps, got '+frameTimes.at(-1));
{
  const n=activeNames().length,step=2*Math.PI/n,TOP=-Math.PI/2;
  const firstArcs=[];let take=false;
  for(const x of arcCalls){if(x==='frame'){take=true;continue;}if(take){firstArcs.push(x[0]);take=false;}}
  const rotations=firstArcs.map(a=>a-TOP+.5*step);
  // finish() normalises the rotation to 0–2π, so compare frames modulo a full turn.
  const wrap=x=>{const t=2*Math.PI;return ((x+Math.PI)%t+t)%t-Math.PI;};
  const steps=rotations.slice(1).map((r,i)=>wrap(r-rotations[i]));
  assert(steps.every(x=>x>=-1e-9),'Wheel never turns backwards');
  assert(Math.max(...steps)<=step*.5,'At 30fps no frame moves more than half a segment: '+Math.max(...steps).toFixed(3));
  const finalRotation=((rotations.at(-1)%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
  const under=(Math.round(-finalRotation/step)%n+n)%n;
  assert.equal(activeNames()[under],e['result-title'].textContent,'Segment under the pointer is the announced winner');
}
assert.equal(e.spin.getAttribute('aria-disabled'),'false');assert.equal(focused,e.spin);
assert(e.result.classes.has('winner'));assert.equal(stored().history.length,Math.min(historyBefore+1,8));
assert.equal(e.confetti.children.length,36);assert(activeNames().includes(e['dock-title'].textContent));
assert.equal(e['dock-title'].textContent,e['result-title'].textContent);assert(audioNotes.length>0);
// Verify the landing-angle invariant for every possible segment with 1-12 items.
for(let n=1;n<=12;n++) for(let chosen=0;chosen<n;chosen++){
  const tau=2*Math.PI,step=tau/n;
  for(const offset of [-.32*step,0,.32*step]){
    const target=((-chosen*step+offset)%tau+tau)%tau;
    const selected=(Math.round(-target/step)%n+n)%n;
    assert.equal(selected,chosen);
  }
}
console.log('PASS: migration, storage backup, filters, name validation, editing, inline persistent Undo, duplicate restore prevention, category restore, mobile winner text, focus, preferences, history, animated lock, 30 fps landing accuracy, Reduce Motion reveal and duplicate-press guard.');
