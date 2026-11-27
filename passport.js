// Reading uses flat HTML. Only the cover and a temporary sheet enter 3D.
export function passportPageCount(stampCount) {
  // Keep a blank sheet after the collection, just like a paper passport.
  return Math.ceil((Math.max(1,Math.ceil(stampCount/4))+2)/2)*2;
}

export function passportPageStart(page,compact,total) {
  const bounded=Math.max(0,Math.min(page,total-(compact?1:2)));
  return compact?bounded:bounded-bounded%2;
}

export function createPassport({icon, escape, resultLabel, categoryName, formatDate}) {
  const $=selector=>document.querySelector(selector);
  const scene=$('#passport-scene'), book=$('#passport-book'), cover=$('#passport-cover');
  const left=$('#passport-identity'), right=$('#passport-stamp-page');
  const summary=left.innerHTML;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const compact=matchMedia('(max-width: 760px)');
  const animations=new Set();
  const pad=value=>String(value).padStart(2,'0');
  const angles=[-7,5,4,-5];
  let currentState, items=[], position=0, active=false, busy=false, generation=0, lastWinCount=0;
  let turningSheet, stationaryPage;

  function stop() {
    generation++;
    for(const animation of animations)animation.cancel();
    animations.clear();
    turningSheet?.remove();turningSheet=null;
    stationaryPage?.remove();stationaryPage=null;
    busy=false;
    scene.classList.remove('is-animating','is-turning');
    scene.removeAttribute('aria-busy');
    cover.querySelector('.passport-cover-inside').replaceChildren();
  }
  function accessible(open) {
    left.inert=!open;
    right.inert=!open||compact.matches;
  }
  function settle() {
    scene.classList.add('is-open','is-settled');
    scene.classList.remove('is-animating','is-turning');
    scene.removeAttribute('aria-busy');
    busy=false;
    accessible(true);
  }
  function animate(element,keyframes,options) {
    const animation=element.animate(keyframes,{fill:'both',...options});
    animations.add(animation);
    return animation.finished.finally(()=>{animations.delete(animation);animation.cancel();});
  }
  function entries() {
    return currentState.challenges.filter(challenge=>currentState.records.get(challenge.id)?.won).map(challenge=>({challenge,record:currentState.records.get(challenge.id)})).sort((a,b)=>new Date(b.record.achieved)-new Date(a.record.achieved));
  }
  function stampMarkup({challenge,record},index) {
    const best=(challenge.direction==='under'?Math.min:Math.max)(...record.attempts.map(attempt=>attempt.value));
    const result=resultLabel(challenge,best), date=formatDate(record.achieved);
    return `<button class="achievement-stamp stamp-${index%4}" type="button" data-category="${escape(challenge.category)}" style="--stamp-tilt:${angles[index%4]}deg" data-open="${escape(challenge.id)}" aria-label="${escape(challenge.title)}, ${escape(result)}, completed ${escape(date)}. Open challenge."><span class="stamp-category">${escape(categoryName(challenge.category))} · ${challenge.type==='benchmark'?'REFERENCE':'PERSONAL'}</span>${icon(challenge.icon)}<strong title="${escape(challenge.title)}">${escape(challenge.title)}</strong><span class="stamp-result">${escape(result)}</span><span class="stamp-date">${escape(date)}</span></button>`;
  }
  function controls(number) {
    const total=passportPageCount(items.length), first=position===0;
    const previous=number===position&&position>0;
    const next=number===position+(compact.matches?0:1)&&position+(compact.matches?1:2)<total;
    const cue=next&&first?' has-page-cue':'';
    return `<div class="paper-navigation"><span class="paper-page-count">${pad(number+1)} / ${pad(total)}</span>${previous?`<button class="page-turn page-turn-previous" type="button" data-passport-page="previous" aria-label="Previous ${compact.matches?'page':'pages'}">${icon('chevron')}<span>Back</span></button>`:''}${next?`<button class="page-turn page-turn-next${cue}" type="button" data-passport-page="next" aria-label="Next ${compact.matches?'page':'pages'}${first?'. More pages available':''}"><span>${first?'Turn page':'Next'}</span>${icon('chevron')}<span class="page-corner" aria-hidden="true"></span></button>`:''}</div>`;
  }
  function leafMarkup(number) {
    if(number===0)return summary+controls(number);
    const selected=items.slice((number-1)*4,number*4);
    const stampPages=Math.max(1,Math.ceil(items.length/4));
    const endpaper=number===passportPageCount(items.length)-1&&number>stampPages;
    const empty=number===1&&!items.length;
    const heading=endpaper?'Keep being curious.':number>stampPages?'Room for more':'Your stamps';
    const content=selected.length?selected.map(stampMarkup).join(''):`<div class="passport-first-stamp"><div class="first-stamp-seal" aria-hidden="true">${icon(endpaper?'globe':'compass')}</div><h4>${empty?'No stamps yet':endpaper?'A little better.':'Your next stamp goes here'}</h4><p>${empty?'Complete a challenge to add your first stamp.':endpaper?'At a lot of things.':'Try something new and make it part of your story.'}</p><button class="passport-paper-link" type="button" data-action="explore">Explore challenges ${icon('chevron')}</button></div>`;
    return `<div class="paper-topline"><span>${endpaper?'BETTER THAN AVERAGE':'ACHIEVEMENT STAMPS'}</span><span>${pad(number+1)}</span></div><div class="passport-page-heading"><h3>${heading}</h3><p>${selected.length?'Select a stamp to see the result.':empty?'One stamp for each completed challenge.':endpaper?'There’s always something else to try.':'A blank page for the skills still to come.'}</p></div><div class="passport-stamps">${content}</div>${controls(number)}`;
  }
  function renderLeaf(element,number,side) {
    element.className=`passport-paper passport-${side}-page ${number===0?'passport-identity':'passport-stamp-page'}`;
    element.innerHTML=leafMarkup(number);
    element.dataset.page=number;
    element.setAttribute('aria-label',`Page ${number+1} of ${passportPageCount(items.length)}. ${number===0?'Your passport summary':'Achievement stamps'}`);
    element.querySelector('[data-passport-total="stamps"]')?.replaceChildren(pad(items.length));
    element.querySelector('[data-passport-total="categories"]')?.replaceChildren(pad(new Set(items.map(item=>item.challenge.category)).size));
  }
  function paint() {
    const total=passportPageCount(items.length);
    position=passportPageStart(position,compact.matches,total);
    renderLeaf(left,position,'left');
    right.hidden=compact.matches;
    if(compact.matches)right.replaceChildren();
    else renderLeaf(right,position+1,'right');
    $('#passport-page-status').textContent=compact.matches?`Page ${position+1} of ${total}`:`Pages ${position+1}–${position+2} of ${total}`;
    accessible(active&&!busy);
  }
  function render(state=currentState) {
    currentState=state;items=entries();
    if(items.length!==lastWinCount)position=0;
    lastWinCount=items.length;
    const interrupted=busy;
    if(interrupted)stop();
    paint();
    if(interrupted&&active)settle();
  }
  async function enter() {
    stop();active=true;position=0;paint();
    scene.classList.remove('is-open','is-settled');
    accessible(false);
    if(reduced.matches||!cover.animate){settle();return;}
    busy=true;
    const entry=generation;
    // A decorative copy rides the cover, then yields to flat, sharp text.
    if(!compact.matches) {
      const inside=left.cloneNode(true);inside.removeAttribute('id');inside.inert=true;
      inside.querySelector('.paper-navigation')?.remove();
      cover.querySelector('.passport-cover-inside').append(inside);
    }
    scene.classList.add('is-open','is-animating');
    scene.setAttribute('aria-busy','true');
    const style=getComputedStyle(book);
    const from=style.getPropertyValue('--book-closed-transform').trim();
    const to=style.getPropertyValue('--book-open-transform').trim();
    try {
      await Promise.all([
        animate(book,[{transform:from},{transform:to}],{duration:1000,easing:'cubic-bezier(.22,.7,.2,1)'}),
        animate(cover,compact.matches?[{transform:'rotateY(0deg)',opacity:1},{transform:'rotateY(-100deg)',opacity:1,offset:.7},{transform:'rotateY(-165deg)',opacity:0}]:[{transform:'rotateY(0deg)'},{transform:'rotateY(-180deg)'}],{duration:1000,delay:80,easing:'cubic-bezier(.3,0,.2,1)'})
      ]);
      if(active&&entry===generation){cover.querySelector('.passport-cover-inside').replaceChildren();settle();}
    }catch {if(active&&entry===generation){stop();settle();}}
  }
  function leave() {stop();active=false;scene.classList.remove('is-open','is-settled');accessible(false);}
  function decorativeCopy(element) {
    const clone=element.cloneNode(true);
    clone.removeAttribute('id');clone.removeAttribute('aria-label');clone.inert=true;
    clone.querySelector('.paper-navigation')?.remove();
    return clone;
  }
  async function turn(direction,focus=false) {
    if(!active||busy)return;
    const step=compact.matches?1:2, total=passportPageCount(items.length);
    const target=position+(direction==='next'?step:-step);
    if(target<0||target>total-step)return;
    if(focus)scene.focus({preventScroll:true});
    if(reduced.matches||!book.animate){position=target;paint();restoreFocus(direction,focus);return;}
    busy=true;
    const entry=++generation, forward=direction==='next';
    // Keep the other old page in place until the turning paper covers it.
    // On phones a backward turn brings the incoming page over the old page.
    if(!compact.matches||!forward) {
      stationaryPage=decorativeCopy(compact.matches?left:forward?left:right);
      stationaryPage.classList.add('passport-stationary-page');
    }
    const outgoing=decorativeCopy(compact.matches?left:forward?right:left);
    position=target;paint();
    const incoming=decorativeCopy(compact.matches?left:forward?left:right);
    turningSheet=document.createElement('div');turningSheet.className=`passport-turning-sheet ${forward?'is-forward':'is-backward'}`;
    turningSheet.setAttribute('aria-hidden','true');turningSheet.inert=true;
    const front=!compact.matches&&!forward?incoming:outgoing;
    const back=!compact.matches&&!forward?outgoing:incoming;
    front.classList.add('turn-face','turn-face-front');back.classList.add('turn-face','turn-face-back');
    turningSheet.append(front,back);
    if(stationaryPage)book.append(stationaryPage);
    book.append(turningSheet);
    scene.classList.add('is-turning');scene.setAttribute('aria-busy','true');accessible(false);
    try {
      const frames=compact.matches?(forward?[
        {transform:'rotateY(0deg)',opacity:1},
        {transform:'rotateY(-85deg)',opacity:1,offset:.85},
        {transform:'rotateY(-100deg)',opacity:0}
      ]:[
        {transform:'rotateY(-100deg)',opacity:0},
        {transform:'rotateY(-85deg)',opacity:1,offset:.15},
        {transform:'rotateY(0deg)',opacity:1}
      ]):[{transform:`rotateY(${forward?0:-180}deg)`},{transform:`rotateY(${forward?-180:0}deg)`}];
      await animate(turningSheet,frames,{duration:compact.matches?540:720,easing:'cubic-bezier(.35,.04,.2,1)'});
      if(active&&entry===generation){turningSheet.remove();turningSheet=null;stationaryPage?.remove();stationaryPage=null;settle();restoreFocus(direction,focus);}
    }catch {if(active&&entry===generation){stop();settle();restoreFocus(direction,focus);}}
  }
  function restoreFocus(direction,focus) {
    if(focus)(scene.querySelector(`[data-passport-page="${direction}"]`)||scene.querySelector('[data-passport-page]')||scene).focus({preventScroll:true});
  }
  scene.addEventListener('click',event=>{
    const button=event.target.closest('[data-passport-page]');
    if(button)turn(button.dataset.passportPage,event.detail===0);
  });
  scene.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||event.target.closest('input,textarea,select'))return;
    event.preventDefault();turn(event.key==='ArrowRight'?'next':'previous',true);
  });
  // Commit the requested page when preferences change; canceled promises cannot
  // revive a stale animation or leave the book's contents inaccessible.
  function finishForPreference() {stop();paint();if(active)settle();}
  reduced.addEventListener('change',finishForPreference);
  compact.addEventListener('change',finishForPreference);
  return {render,enter,leave};
}
