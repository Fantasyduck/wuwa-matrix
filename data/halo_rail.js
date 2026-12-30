/* 顺位数字固定在刻度上，换位时只移动队伍内容与选中指针。 */
(()=>{
  const glyphs=[
    'M0 5L5 0H15V19L10 24H0ZM4 6V21H9L11 18V3H6Z',
    'M2 4L9 0H12V24H7V5L2 8Z',
    'M0 5L5 0H15V10L11 14H6L4 16V20H15L12 24H0V14L4 10H10L11 9V4H6L5 5V7H0Z',
    'M0 4L4 0H15V9L12 12L15 14V20L11 24H0V20H9L11 18V14H4L6 10H10L11 9V4Z',
    'M8 0H13L4 14H10V9L14 5V14H16V18H14V24H10V18H0V13Z',
    'M0 0H16L13 4H4V10H15V19L10 24H0V20H9L11 18V14H0Z',
    'M5 0H15L12 4H6L4 6V10H15V19L10 24H0V5ZM4 14V20H9L11 18V14Z',
    'M0 0H15V6L7 24H2L11 5V4H0Z',
    'M4 0H15V9L12 12L15 14V20L11 24H0V15L3 12L0 10V4ZM4 6V10H10L11 9V4H6ZM4 15V20H9L11 18V14H5Z',
    'M5 0H15V19L10 24H0L3 20H9L11 18V14H0V5ZM4 6V10H11V4H6Z'
  ];
  const haloColors={冷凝:'#58b7e9',热熔:'#ed815b',导电:'#a18be2',气动:'#42bda0',衍射:'#e8b451',湮灭:'#d865a4'};
  const pointer='<span class="hr-pointer"><svg viewBox="0 0 18 48" fill="currentColor"><path d="M9 0 10 15 17 24 10 33 9 48 8 33 1 24 8 15Z"/><path d="M9 19 13 24 9 29 5 24Z" fill="var(--page)"/></svg></span>';
  let rail,rows=[],selected=null,observer,prevPage,nextPage;

  const locate=document.getElementById('haloLocate');
  const roster=document.getElementById('haloRoster');
  const rosterRows=document.getElementById('haloRosterRows');
  let anchor=null;

  // 列表仅在展开时生成，直接使用与顺位栏相同的队名、头像和分数。
  function openRoster(){
    if(!rows.length)return;
    roster.querySelector('small').textContent=`共 ${rows.length} 队 · ${rows.filter(r=>r.on).length} 队上场`;
    rosterRows.replaceChildren(...rows.map((r,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.team=r.id;
      button.setAttribute('aria-pressed',String(r.current));
      button.setAttribute('aria-label',r.button.title);
      button.innerHTML=`${digits(i+1)}<b></b><span class="hr-faces" aria-hidden="true"></span><strong></strong>`;
      button.querySelector('b').textContent=r.name.textContent;
      button.querySelector('strong').textContent=r.score.textContent;
      button.querySelector('.hr-faces').append(...state.teams[i].members.map(avatar));
      return button;
    }));
    roster.showModal();
    const active=rosterRows.querySelector('[aria-pressed=true]');
    if(active){
      active.focus({preventScroll:true});
      rosterRows.scrollTop=active.offsetTop-(rosterRows.clientHeight-active.offsetHeight)/2;
    }
  }
  document.getElementById('haloRosterOpen').onclick=openRoster;
  document.getElementById('haloRosterClose').onclick=()=>roster.close();
  roster.addEventListener('click',e=>{
    const button=e.target.closest('[data-team]');
    if(button){
      roster.close();
      window.haloStudio.select(button.dataset.team);
      reveal();
    }else if(e.target===roster)roster.close();
  });
  roster.addEventListener('close',()=>{if(!roster.open)rosterRows.replaceChildren();});
  locate.onclick=()=>{
    reveal(null,true);
    rows.find(r=>r.current)?.button.focus({preventScroll:true});
  };

  function digits(n){
    const chars=String(n).padStart(2,'0').split('');
    const paths=chars.map((digit,j)=>`<path transform="translate(${j*18} 0)" d="${glyphs[digit]}"/>`).join('');
    return `<svg class="hr-rank" viewBox="0 0 ${chars.length*18+4} 26" fill="currentColor" fill-rule="evenodd"><g transform="translate(5 1) skewX(-11)">${paths}</g></svg>`;
  }

  function addRow(){
    const button=document.createElement('button');
    button.type='button';
    button.className='hr-row';
    button.innerHTML=`<span class="hr-order" aria-hidden="true">${digits(rows.length+1)}${pointer}</span>
      <span class="hr-ticket"><span class="hr-name"></span><span class="hr-score"></span>
      <span class="hr-faces" aria-hidden="true"></span></span>`;
    const child=name=>button.querySelector('.hr-'+name);
    const row={button,ticket:child('ticket'),name:child('name'),score:child('score'),faces:child('faces'),pointer:child('pointer')};
    rail.append(button);
    rows.push(row);
    return row;
  }
  function avatar(member){
    const slot=document.createElement('span');
    slot.className='hr-face';
    if(!member){slot.classList.add('hr-empty');return slot;}
    slot.style.setProperty('--hr-element',haloColors[member.element]||EL_COLOR.零);
    const img=document.createElement('img');
    img.alt='';
    img.draggable=false;
    img.onerror=()=>{if(!resourceImageError(img))slot.textContent=Array.from(member.name||'?')[0];};
    img.src=charIcon(member);
    slot.append(img);
    slot.insertAdjacentHTML('beforeend',elementIcon(member.element));
    return slot;
  }
  function update(row,t,index,active){
    const button=row.button;
    const members=t.members;
    const name=t.name||'队伍 '+(index+1);
    const score=fmt(Math.max(0,Number(t.score)||0));
    const supported=matrixSupport.selected(t);
    const faceKey=members.map(m=>m?.id||'').join('/')+(supported?'/sp'+(t.supportIds||[]).join(','):'');
    const current=t.id===active;
    if(row.current!==current){
      row.current=current;
      button.setAttribute('aria-pressed',String(current));
    }
    if(row.id===t.id&&row.faceKey===faceKey&&row.on===t.on&&row.name.textContent===name&&row.value===score)return;
    row.id=t.id;
    row.on=t.on;
    row.value=score;
    button.dataset.hrTeam=t.id;
    button.classList.toggle('hr-idle',!t.on);
    button.classList.toggle('hr-support',supported);
    row.name.textContent=name;
    row.score.textContent=t.on?score:'待命';
    if(row.faceKey!==faceKey){
      row.faceKey=faceKey;
      row.faces.replaceChildren(...[0,1,2].map(i=>avatar(members[i])));
    }
    const names=members.filter(Boolean).map(m=>m.name+' · '+m.element).join('、');
    const desc=`第 ${index+1} 位，${name}，${t.on?'':'待命，'}预估 ${score} 分，${names||'未选择角色'}`;
    button.title=desc+(supported?'，算力支援 · '+(matrixSupport.names(t)||'待补全'):'');
    button.setAttribute('aria-label',button.title);
  }

  function updatePages(){
    if(!rail.clientWidth)return;
    const end=rail.scrollWidth-rail.clientWidth;
    const atStart=rail.scrollLeft<=1,atEnd=rail.scrollLeft>=end-1;
    if(prevPage.disabled!==atStart)prevPage.disabled=atStart;
    if(nextPage.disabled!==atEnd)nextPage.disabled=atEnd;
    const current=rows.find(r=>r.current);
    const horizontal=getComputedStyle(rail).display==='flex';
    const view=rail.getBoundingClientRect(),rect=current?.button.getBoundingClientRect();
    const away=!!rect&&(horizontal
      ?rect.left<view.left-2||rect.right>view.right+2
      :rect.top<view.top-2||rect.bottom>view.bottom+2);
    // 记录浏览位置而非滚动像素，旋转手机引起横竖布局切换时仍能看到原来的队伍。
    if(away){
      const first=rows[0].button.getBoundingClientRect();
      const index=horizontal?Math.round(rail.scrollLeft/first.width):Math.round(rail.scrollTop/first.height);
      anchor=rows[index]?.id;
    }else anchor=null;
    if(locate.hidden===away)locate.hidden=!away;
  }
  function scrollToX(left){
    rail.scrollTo({left,behavior:matrixMotionAllowed()?'smooth':'instant'});
  }
  function pageButton(direction){
    const button=document.createElement('button');
    button.type='button';
    button.className='hr-page';
    button.title=direction<0?'查看前一组队伍':'查看后一组队伍';
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-controls',rail.id);
    button.onclick=()=>scrollToX(rail.scrollLeft+direction*rail.clientWidth);
    return button;
  }
  // 选队时仅滚动必要距离，浏览列表本身不改变当前队伍。
  function reveal(keepId=null,center=false){
    const row=rows.find(r=>r.id===keepId)||rows.find(r=>r.current);
    if(!row||!rail.clientWidth){updatePages();return;}
    const box=rail.getBoundingClientRect(),at=row.button.getBoundingClientRect();
    const horizontal=getComputedStyle(rail).display==='flex';
    const start=horizontal?at.left-box.left:at.top-box.top;
    const room=horizontal?box.width-at.width:box.height-at.height;
    let delta=Math.min(0,start)||Math.max(0,start-room);
    if(keepId!=null)delta=start;
    if(center)delta=start-room/2;
    const axis=horizontal?'left':'top';
    if(Math.abs(delta)>.5)rail.scrollTo({
      [axis]:(horizontal?rail.scrollLeft:rail.scrollTop)+delta,
      behavior:center&&matrixMotionAllowed()?'smooth':'instant'
    });
    updatePages();
  }
  function animateFrom(node,from){
    if(!from)return;
    const rect=node.getBoundingClientRect();
    const x=from.left-rect.left,y=from.top-rect.top;
    if(Math.abs(x)+Math.abs(y)<1||Math.abs(x)>rail.clientWidth||Math.abs(y)>rail.clientHeight)return;
    node.animate([{transform:`translate(${x}px,${y}px)`},{transform:'none'}],{duration:320,easing:'cubic-bezier(.18,.76,.22,1)'});
  }
  function sync(t){
    const mount=document.getElementById('haloRail');
    if(!mount)return;
    if(rail!==mount)bind(mount);
    const teams=state.teams,active=t?.id??null;
    const changed=rows.length!==teams.length||rows.some((r,i)=>r.id!==teams[i].id);
    const switching=changed||selected!==active;
    const motion=switching&&rail.animate&&matrixMotionAllowed()&&rail.clientWidth>0;
    const previous=motion&&rows.find(r=>r.current)?.pointer.getBoundingClientRect();
    const before=motion&&changed?new Map(rows.map(r=>[r.id,r.ticket.getBoundingClientRect()])):null;
    selected=active;
    while(rows.length>teams.length)rows.pop().button.remove();
    teams.forEach((team,i)=>update(rows[i]||addRow(),team,i,active));
    if(!switching)return;
    anchor=null;
    const rank=teams.indexOf(t)+1;
    locate.querySelector('span').textContent='回到 '+String(rank).padStart(2,'0');
    locate.setAttribute('aria-label','回到当前队伍，第 '+rank+' 位');
    rail.classList.toggle('hr-long',teams.length>5);
    reveal();
    if(motion){
      const current=rows.find(r=>r.current);
      if(current&&previous)animateFrom(current.pointer,previous);
      if(before){
        const view=rail.getBoundingClientRect();
        for(const row of rows){
          const from=before.get(row.id);
          if(from&&from.bottom>view.top&&from.top<view.bottom&&from.right>view.left&&from.left<view.right)animateFrom(row.ticket,from);
        }
      }
    }
  }

  function bind(host){
    if(observer)observer.disconnect();
    rail=host;rows=[];selected=null;
    rail.setAttribute('role','group');
    rail.setAttribute('aria-label','队伍顺序');
    const viewport=document.createElement('div');
    viewport.className='hr-viewport';
    rail.before(viewport);
    prevPage=pageButton(-1);
    nextPage=pageButton(1);
    viewport.append(prevPage,rail,nextPage);
    // 旋转时浏览器会先清零旧滚动轴，再通知 ResizeObserver。
    // 在新尺寸恢复完成前忽略这次 scroll，避免覆盖上一次浏览位置。
    let width=rail.clientWidth,height=rail.clientHeight;
    rail.addEventListener('scroll',()=>{
      if(!observer||rail.clientWidth===width&&rail.clientHeight===height)updatePages();
    },{passive:true});
    rail.addEventListener('keydown',e=>{
      const i=rows.findIndex(r=>r.button===e.target);
      if(i<0||e.metaKey||e.altKey||e.ctrlKey)return;
      const j={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-1,ArrowDown:i+1,Home:0,End:rows.length-1}[e.key];
      if(j===undefined)return;
      e.preventDefault();
      if(!rows[j])return;
      window.haloStudio.select(rows[j].id);
      rows[j].button.focus({preventScroll:true});
    });
    if(window.ResizeObserver){
      observer=new ResizeObserver(()=>{
        if(!rail.clientWidth)return;
        if(rail.clientWidth!==width||rail.clientHeight!==height)reveal(anchor);
        else updatePages();
        width=rail.clientWidth;height=rail.clientHeight;
      });
      observer.observe(rail);
    }
    bindDrag();
  }

  function bindDrag(){
    let source,target,frame,speed,pan,swiped=false;
    function scroll(){
      rail.scrollTop+=speed;
      frame=requestAnimationFrame(scroll);
    }
    function clearTarget(){
      target?.classList.remove('hr-drop');
      target=null;
      cancelAnimationFrame(frame);
      frame=null;
    }
    function stop(){
      clearTarget();
      source?.classList.remove('hr-drag');
      source=null;
    }
    // 竖排鼠标拖放换位。横排拖动只平移视图，纵向滚页与双指缩放交给浏览器。
    rail.addEventListener('pointerdown',e=>{
      const row=e.target.closest('[data-hr-team]');
      const horizontal=getComputedStyle(rail).display==='flex';
      if(row)row.draggable=e.pointerType==='mouse'&&!horizontal;
      if(!e.isPrimary||e.button!==0)return;
      swiped=false;
      if(!horizontal||rail.scrollWidth<=rail.clientWidth)return;
      pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:rail.scrollLeft,time:e.timeStamp};
      (row||rail).setPointerCapture(e.pointerId);
    });
    rail.addEventListener('pointermove',e=>{
      if(e.pointerId!==pan?.id)return;
      const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
      if(!swiped){
        if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
        if(Math.abs(dy)>Math.abs(dx)){pan=null;return;}
        swiped=true;
        rail.classList.add('hr-panning');
      }
      rail.scrollLeft=pan.left-dx;
    });
    function finishPan(e){
      if(e.pointerId!==pan?.id)return;
      const gesture=pan;
      pan=null;
      rail.classList.remove('hr-panning');
      if(!swiped||getComputedStyle(rail).display!=='flex')return;
      const step=rows[0]?.button.getBoundingClientRect().width;
      if(!step)return;
      let target=Math.round(rail.scrollLeft/step);
      const from=Math.round(gesture.left/step),distance=gesture.x-e.clientX;
      // 短促轻扫至少移动一个位置，取消手势时只对齐格线。
      if(e.type==='pointerup'&&target===from&&Math.abs(distance)>=12&&e.timeStamp-gesture.time<250){
        target+=Math.sign(distance);
      }
      scrollToX(target*step);
    }
    rail.addEventListener('pointerup',finishPan);
    rail.addEventListener('pointercancel',finishPan);
    rail.addEventListener('lostpointercapture',finishPan);
    rail.addEventListener('click',e=>{
      if(swiped&&e.detail)return;
      const button=e.target.closest('[data-hr-team]');
      if(button){
        if(button.dataset.hrTeam===selected)reveal();
        else window.haloStudio.select(button.dataset.hrTeam);
      }
    });
    rail.addEventListener('dragstart',e=>{
      source=e.target.closest('[data-hr-team]');
      if(!source)return;
      source.classList.add('hr-drag');
      e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('application/x-matrix-team',source.dataset.hrTeam);
    });
    rail.addEventListener('dragenter',e=>{if(source)e.preventDefault();});
    rail.addEventListener('dragover',e=>{
      if(!source)return;
      e.preventDefault();
      e.dataTransfer.dropEffect='move';
      const row=e.target.closest('[data-hr-team]');
      if(target!==row){
        clearTarget();
        target=row;
        if(target!==source)target?.classList.add('hr-drop');
      }
      const rect=rail.getBoundingClientRect();
      speed=e.clientY<rect.top+36?-6:e.clientY>rect.bottom-36?6:0;
      if(speed&&!frame&&rail.scrollHeight>rail.clientHeight)scroll();
      if(!speed&&frame){cancelAnimationFrame(frame);frame=null;}
    });
    rail.addEventListener('dragleave',e=>{if(!rail.contains(e.relatedTarget))clearTarget();});
    rail.addEventListener('dragend',stop);
    rail.addEventListener('drop',e=>{
      if(!source)return;
      e.preventDefault();
      const id=source.dataset.hrTeam;
      const pos=rows.findIndex(r=>r.button===e.target.closest('[data-hr-team]'));
      stop();
      if(pos>=0&&moveTeamTo(id,pos))rows[pos].button.focus({preventScroll:true});
    });
  }
  window.haloRail={sync};
})();
