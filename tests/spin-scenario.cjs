'use strict';
/**
 * In-page spin measurement shared by the browser runners.
 * The function below is serialised and run inside the page. It hooks the canvas
 * (to recover the wheel angle on every frame) and, when asked, requestAnimationFrame
 * (to simulate 30 or 60 fps). The app reads both globals when a spin runs, so the hooks
 * can be installed after the page has loaded.
 */
async function spinScenario(opts){
  const o=Object.assign({fps:'native',scroll:'top',forceReduced:false,fast:false,spins:1,doublePress:true,interfere:null},opts||{});
  const TAU=2*Math.PI,TOP=-Math.PI/2,R=373;
  const $=id=>document.getElementById(id);
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  if(o.forceReduced){const real=window.matchMedia.bind(window);window.matchMedia=q=>/prefers-reduced-motion/.test(q)?{matches:true,media:q,addEventListener(){},removeEventListener(){}}:real(q);}
  // Frame recorder: first segment arc after each clearRect gives the rotation for that frame.
  const P=CanvasRenderingContext2D.prototype;
  if(!P.__spinHooked){
    P.__spinHooked=true;
    const clear=P.clearRect,arc=P.arc;
    P.clearRect=function(...a){window.__frame={t:performance.now(),first:true};return clear.apply(this,a);};
    P.arc=function(x,y,r,a,b,...rest){
      if(r===R&&window.__frame&&window.__frame.first&&window.__onSegmentArc){window.__frame.first=false;window.__onSegmentArc(a,window.__frame.t);}
      return arc.call(this,x,y,r,a,b,...rest);
    };
  }
  const nativeRaf=window.__nativeRaf||(window.__nativeRaf=window.requestAnimationFrame.bind(window));
  let queue=null;
  if(o.fast){queue=[];window.requestAnimationFrame=cb=>{queue.push(cb);return queue.length;};}
  else if(o.fps==='native')window.requestAnimationFrame=nativeRaf;
  else{const iv=1000/o.fps;let last=0;window.requestAnimationFrame=cb=>{const now=performance.now(),next=Math.max(last+iv,now);last=next;return setTimeout(()=>cb(next),next-now);};}
  function view(){
    const box=$('wheelbox').getBoundingClientRect(),dock=$('spin-dock');
    const fixed=getComputedStyle(dock).position==='fixed',limit=fixed?dock.getBoundingClientRect().top:innerHeight;
    const visible=Math.max(0,Math.min(box.bottom,limit)-Math.max(box.top,0));
    return {ratio:+(visible/box.height).toFixed(3),achievable:+Math.min(1,(limit-20)/box.height).toFixed(3),
      pointerVisible:box.top-12>=0&&box.top+11<=limit,fixedDock:fixed};
  }
  function place(){
    if(o.scroll==='top')scrollTo({top:0,behavior:'instant'});
    else if(o.scroll==='add')$('addform').scrollIntoView({block:'center',behavior:'instant'});
    else if(o.scroll==='history')scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
  }
  const names=()=>[...document.querySelectorAll('#activities .item:not(.excluded) strong')].map(e=>e.textContent);
  const colours=['#d4f478','#fac88d','#c6b9ee','#acd9cf','#f1d777','#b6cbed','#f1b7c7','#b8db98','#ebc9a5','#c8d9e0','#e4bdd9','#c9dca0'];
  const allNames=()=>[...document.querySelectorAll('#activities .item strong')].map(e=>e.textContent);
  function pixelWinner(){
    // Sample the canvas just inside the rim, straight under the pointer (clear of labels and the winner outline).
    const cv=$('wheel'),ctx=cv.getContext('2d'),c=cv.width/2,y=Math.round(c-.88*(c-12));
    const d=ctx.getImageData(c,y,1,1).data;let best=-1,bd=1e9;
    colours.forEach((h,i)=>{const rgb=[1,3,5].map(k=>parseInt(h.slice(k,k+2),16));const dd=(rgb[0]-d[0])**2+(rgb[1]-d[1])**2+(rgb[2]-d[2])**2;if(dd<bd){bd=dd;best=i;}});
    return {colourIndex:best,distance:bd};
  }
  const out=[];
  for(let s=0;s<o.spins;s++){
    place();await sleep(o.fast?0:120);
    const eligible=names(),n=eligible.length,step=TAU/n,historyBefore=document.querySelectorAll('#history-list .historyrow').length;
    const frames=[];let initial=null,firstMove=null;
    window.__onSegmentArc=(a,t)=>{const rot=a-TOP+.5*step;if(initial===null)initial=rot;frames.push({t,rot});
      if(firstMove===null&&Math.abs(rot-initial)>1e-6)firstMove={t,view:view()};};
    let winnerAt=null,viewAtWinner=null;const mo=new MutationObserver(()=>{if(winnerAt===null&&$('result').classList.contains('winner')){winnerAt=performance.now();viewAtWinner=view();}});
    mo.observe($('result'),{attributes:true,attributeFilter:['class']});
    // Interference cases reproduce ST-001 conditions: a scroll-end event left over from an
    // earlier scroll, a smooth scroll the engine never performs, and a tap during a smooth scroll.
    const nativeScrollTo=window.scrollTo;
    if(o.interfere==='smoothIgnored')window.scrollTo=function(a,b){if(a&&typeof a==='object'&&a.behavior==='smooth')return;return nativeScrollTo.apply(window,arguments);};
    if(o.interfere==='midScroll'){nativeScrollTo.call(window,{top:document.documentElement.scrollHeight,behavior:'smooth'});await sleep(40);}
    const t0ms=performance.now();
    $('spin').click();
    if(o.interfere==='staleScrollend'){window.dispatchEvent(new Event('scrollend'));document.dispatchEvent(new Event('scrollend'));}
    // Feedback must be in place synchronously, before the next frame is painted.
    const label=$('spin-label').textContent,resultTitle=$('result-title').textContent,busy=$('spin').getAttribute('aria-disabled');
    if(o.doublePress)$('spin').click();
    if(o.fast){let t=performance.now();for(let k=0;k<2000&&queue.length;k++){const batch=queue.splice(0);t+=1000/60;batch.forEach(cb=>cb(t));}}
    else{const until=performance.now()+9000;while(winnerAt===null&&performance.now()<until)await sleep(25);await sleep(400);}
    window.scrollTo=nativeScrollTo;
    mo.disconnect();window.__onSegmentArc=null;
    const winner=$('result-title').textContent;
    // Movement per frame while turning (frames before the first move and the normalising redraw are excluded).
    const wrap=x=>((x+Math.PI)%TAU+TAU)%TAU-Math.PI;
    const moving=frames.filter(f=>firstMove&&f.t>=firstMove.t);
    let maxStep=0,maxGap=0,backwards=0;
    for(let i=1;i<moving.length;i++){const d=wrap(moving[i].rot-moving[i-1].rot);if(d<-1e-9)backwards++;maxStep=Math.max(maxStep,d);maxGap=Math.max(maxGap,moving[i].t-moving[i-1].t);}
    const last=frames.at(-1),finalRot=last?((last.rot%TAU)+TAU)%TAU:0;
    const under=eligible[(Math.round(-finalRot/step)%n+n)%n];
    const px=pixelWinner(),pxName=allNames()[px.colourIndex];
    out.push({n,label,resultTitle,busy,winner,underPointer:under,pixelName:pxName,pixelDistance:px.distance,
      historyAdded:document.querySelectorAll('#history-list .historyrow').length-historyBefore,
      feedbackLabel:label,firstMove,viewAtWinner,rotatingFrames:moving.length,
      spinMs:firstMove&&winnerAt?Math.round(winnerAt-firstMove.t):null,tapToWinnerMs:winnerAt?Math.round(winnerAt-t0ms):null,
      maxStepPctOfSegment:+(100*maxStep/step).toFixed(1),maxFrameGapMs:Math.round(maxGap),backwards,
      focusOnSpin:document.activeElement===$('spin')});
  }
  window.requestAnimationFrame=nativeRaf;
  return out;
}
module.exports={spinScenario};
