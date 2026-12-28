/* 编排页交互只读现有推演，选中态不写入存档。 */
(()=>{
  const phone=matchMedia('(max-width:767px)'), drawer=matchMedia('(max-width:1359px)');
  const teams=$('#teams'),pool=$('#colPool'),menu=$('#planMenu');
  let expanded=null, returnSlot=null;
  const cards=()=>[...teams.querySelectorAll('.team')];
  function dock(){
    const control=$('#intel .period-switcher');
    if(control)$('#periodDock').replaceChildren(control);
  }
  const panel=$('#colWaves');
  let sort='score',lastPreview='';
  const compact=n=>n>=1e8?(n/1e8).toFixed(2)+' 亿':n>=1e4?(n/1e4).toFixed(2)+' 万':fmt(n);
  function showBattle(pane,view=panel.dataset.view){
    panel.dataset.pane=pane;panel.dataset.view=view;
    panel.querySelectorAll('#battleTabs button,#bloodSwitch button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane===pane||b.dataset.view===view)));
    if(matrixMotionAllowed()){
      const box=$(pane==='intel'?'#battleIntel':pane==='rank'?'#contribution':panel.classList.contains('empty-run')?'#battleStart':view==='wave'?'#waves':'#hpOverview');
      box.animate([{opacity:.45,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:220});
    }
  }
  function rankTeams(){
    const sim=simOf(),box=$('#contrib');
    $('#rankSwitch').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sort===sort)));
    const rows=[...box.querySelectorAll('.row')].map((node,i)=>{
      node.dataset.order??=String(i);
      const t=sim.active[Number(node.dataset.order)],r=sim.rec[t.id];
      const value=sort==='score'?r.score:r.damage;
      return {node,value,r,i:Number(node.dataset.order)};
    }).sort((a,b)=>b.value-a.value||a.i-b.i);
    const total=rows.reduce((n,row)=>n+row.value,0);
    rows.forEach(({node,value,r,i},index)=>{
      const pct=total?value/total*100:0;
      node.querySelector('.share')?.remove();
      node.insertAdjacentHTML('beforeend',`<div class="share"><span>${String(index+1).padStart(2,'0')} · ${compact(r.damage)} 伤害</span><i style="--share:${pct}%;--team:${teamColor(i)}"></i><span>${pct.toFixed(1)}%</span><b>${roleDps(r.damage)} w/s</b></div>`);
      box.append(node);
    });
  }
  function dashboard(){
    const sim=simOf(),total=sim.totalScore,started=sim.active.some(t=>Number(t.score)>0);
    panel.classList.toggle('empty-run',!started);
    const stage=MX_STAGES[state.stageId],waves=stage?.waves||[];
    const w=state.waves.find(w=>sim.hp[w.id]>1e-6)||state.waves.at(-1);
    const enemy=w?.enemies?.[0],art=typeof MATRIX_BOSS_DETAILS!=='undefined'&&MATRIX_BOSS_DETAILS[state.stageId]?.[enemy?.wid];
    const src=art?.background||art?.art||enemy?.icon;
    const img=$('#battleArt');img.hidden=!src;
    if(src&&img.getAttribute('src')!==src)img.src=src;
    $('#battleStage').textContent=state.period.season?.tag||'奇点扩张';
    const tiers=(state.period.scoreLevelRule||[]).map(x=>Number(x.value)).filter(x=>x>0).sort((a,b)=>a-b);
    const track=$('.tier-track'),goal=tiers.at(-1);
    const next=tiers.find(x=>x>total);
    const hint=$('#tierHint');
    hint.title=hint.textContent;
    if(started&&next)hint.textContent='距 '+fmt(next)+' 档还差 '+fmt(next-total)+' 分';
    track.hidden=!goal;track.firstElementChild.style.width=(goal?Math.min(100,total/goal*100):0)+'%';
    track.title=tiers.map(fmt).join(' / ');
    const level=tiers.filter(x=>total>=x).length;
    if(level>Number(track.dataset.level)&&matrixMotionAllowed())track.animate([{boxShadow:'0 0 12px #ffe29a'},{boxShadow:'none'}],600);
    track.dataset.level=level;
    const dmg=$('#sumStats .stat:last-child b');
    dmg.title=fmt(sim.totalDamage);dmg.textContent=compact(sim.totalDamage);
    const line=$('#enemyLine');
    if(line.dataset.stage!==String(state.stageId)){
      line.dataset.stage=state.stageId;
      line.innerHTML=waves.slice(0,5).map(b=>`<img title="${esc(b.name)}" alt="${esc(b.name)}" src="${esc(b.iconUrl||'assets/matrix/'+b.icon+'.webp')}">`).join('');
    }
    $('#startScore').textContent=sim.active.length?'填写得分 →':state.teams.length?'选择上场队伍 →':'添加队伍 →';
    rankTeams();
  }
  $('#startScore').onclick=()=>{
    const active=simOf().active[0];
    if(!state.teams.length){$('#btnAddTeam').click();return;}
    const el=active?cards().find(c=>c.dataset.tid===active.id)?.querySelector('[data-score]'):cards()[0];
    el?.scrollIntoView({block:'center',behavior:matrixMotionAllowed()?'smooth':'instant'});
    el?.focus({preventScroll:true});el?.select?.();
  };
  $('#battleTabs').onclick=e=>{if(e.target.dataset.pane)showBattle(e.target.dataset.pane);};
  $('#bloodSwitch').onclick=e=>{if(e.target.dataset.view)showBattle('battle',e.target.dataset.view);};
  $('#rankSwitch').onclick=e=>{if(e.target.dataset.sort){sort=e.target.dataset.sort;rankTeams();}};
  function spotlight(t){
    const r=simOf().rec[t.id];
    const icons=t.members.filter(Boolean).map(m=>`<img src="${charIcon(m)}" alt="${esc(m.name)}">`).join('');
    return `<div class="squad"><div>${icons}</div><strong>${esc(t.name)}</strong><b>${r?fmt(r.score)+' 分':'待命'}</b></div>`+
      (r?.damage?`<div class="squad-data"><span>推演伤害 <b title="${fmt(r.damage)}">${compact(r.damage)}</b></span><span>DPS <b>${roleDps(r.damage)} w/s</b></span>${teamSwitchCount(r)?'<span>转火 <b>'+teamSwitchCount(r)+' 次</b></span>':''}</div>`:'')+preview(t,false);
  }

  function preview(t,full){
    const r=simOf().rec[t.id];
    if(!r)return '<p class="battle-empty">队伍待命中</p>';
    const hit=state.waves.filter(w=>r.perWave[w.id]>1e-6);
    if(!hit.length)return '<p class="battle-empty">'+(t.score?'本队暂无命中波次':'填入预估得分，查看本队命中的 BOSS')+'</p>';
    if(!full)return '<div class="tprev">'+teamPreviewHTML(t,r,hit,true)+'</div>';
    return '<div class="tprev">'+teamPreviewHTML(t,r,hit,true)+'</div><details class="mobile-math"><summary>查看得分与伤害明细</summary>'+teamPreviewHTML(t,r,hit,false,true)+'</details>';
  }
  function sync(){
    const active=findTeam(state.hoverTeam)||findTeam(state.selectedTeam)||state.teams.find(t=>t.on)||state.teams[0];
    if(expanded&&!findTeam(expanded))expanded=null;
    const id=active?.id;
    const node=$('#activeBattle');
    if(!phone.matches){
      const before=node.scrollTop;
      const content=active?spotlight(active):'<p class="battle-empty">添加队伍，开始编排</p>';
      if(node.dataset.team!==id||lastPreview!==content){
        node.innerHTML=content;
        lastPreview=content;
      }
      node.scrollTop=node.dataset.team===id?before:0;
      node.dataset.team=id||'';
    }
    $('#mobileScore').innerHTML='<span>最终估计得分</span><b>'+fmt(simOf().totalScore)+'</b><small>'+esc($('#tierHint').textContent)+'</small>';
    for(const card of cards()){
      const key=card.dataset.tid,open=phone.matches&&key===expanded;
      card.classList.toggle('focus',key===id);
      const foot=card.querySelector('.team-foot');
      foot.setAttribute('aria-expanded',String(open||state.popTeam===key));
      foot.querySelector('.open-hint').textContent=open||state.popTeam===key?'收起详情 ↑':'查看推演 →';
      let inline=card.querySelector('.inline-battle');
      if(!open){inline?.remove();continue;}
      if(!inline){inline=document.createElement('div');inline.className='inline-battle';card.append(inline);}
      const math=inline.querySelector('details')?.open;
      inline.innerHTML=preview(findTeam(key),true);
      if(math&&inline.querySelector('details'))inline.querySelector('details').open=true;
    }
    applyTeamHighlight(id);
  }
  function pick(){
    const target=pendingCharTarget(), status=$('#pickStatus');
    status.hidden=!target&&!pickedChar;
    status.firstElementChild.textContent=target?'正在选择 · 第 '+(state.teams.indexOf(findTeam(target.tid))+1)+' 队 / 位置 '+(target.si+1):pickedChar?'已选 '+CH_INDEX[pickedChar].name+' · 点击槽位放入':'';
    pool.inert=drawer.matches&&!poolOpen;
    if(target)returnSlot=target;
    if(!poolOpen&&returnSlot){
      const {tid,si}=returnSlot;returnSlot=null;
      cards().find(c=>c.dataset.tid===tid)?.querySelectorAll('.slot')[si]?.focus({preventScroll:true});
    }
    if(drawer.matches&&poolOpen&&!pool.contains(document.activeElement))$('#closePool').focus({preventScroll:true});
  }
  function toggleMobile(id){
    if(!phone.matches)return false;
    const foot=cards().find(c=>c.dataset.tid===id).querySelector('.team-foot');
    const before=foot.getBoundingClientRect().top;
    expanded=expanded===id?null:id;
    sync();
    const delta=foot.getBoundingClientRect().top-before;
    if(delta)window.scrollBy({top:delta,behavior:'instant'});
    if(expanded){
      const view=foot.nextElementSibling;
      const clipped=view.getBoundingClientRect().bottom-innerHeight+84;
      const room=foot.getBoundingClientRect().top-120;
      if(clipped>0&&room>0)window.scrollBy({top:Math.min(Math.max(clipped,Math.max(0,$("#mobileScore").getBoundingClientRect().top)),room),behavior:matrixMotionAllowed()?'smooth':'instant'});
    }
    return true;
  }
  function flash(input){
    const card=input.closest('.team');
    if(matrixMotionAllowed())card.querySelector('.team-result')?.animate([{opacity:.55},{opacity:1}],{duration:220});
  }
  function reveal(){
    const card=cards().at(-1);
    card?.scrollIntoView({block:phone.matches?'center':'nearest',behavior:matrixMotionAllowed()?'smooth':'instant'});
    card?.querySelector('.slot')?.focus({preventScroll:true});
  }
  let hoverLock=false;
  function holdSelection(){
    hoverLock=true;
    document.addEventListener('pointermove',()=>{hoverLock=false;},{once:true});
  }
  function hoverAllowed(){return !hoverLock && !document.activeElement?.matches('[data-score]');}
  function activate(e){
    const card=e.target.closest('.team');
    if(!card||e.target.closest(".inline-battle")||state.selectedTeam===card.dataset.tid&&!state.hoverTeam)return;
    state.selectedTeam=card.dataset.tid;state.hoverTeam=null;sync();
  }
  teams.addEventListener('pointerdown',activate);
  teams.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||!hoverAllowed()||phone.matches)return;
    const key=e.target.closest('.team')?.dataset.tid;
    if(key&&key!==state.hoverTeam)setHoverTeam(key);
  });
  teams.addEventListener('focusin',activate);
  $('#cancelPick').onclick=()=>{pickedChar=null;setPoolOpen(false);};
  $('#closePool').onclick=()=>setPoolOpen(false);
  pool.addEventListener('click',e=>{
    if(e.target.id!=='clearFilters')return;
    Object.assign(state.filters,{el:'全部',rank:'全部',q:''});
    $('#search').value='';KURO.hideUnowned=false;renderElChips();renderPool();markPicked();
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){

      if(menu.open){menu.open=false;menu.querySelector('summary').focus();}
      else if(expanded&&!poolOpen&&!document.querySelector('[role=dialog]:not([hidden])')){expanded=null;sync();}
      if(pickedChar){pickedChar=null;markPicked();}
    }
    if((e.key==='Enter'||e.key===' ')&&e.target.matches('#pool .unit:not(.exhausted), .team-foot')){e.preventDefault();e.target.click();}
    if(e.key==='Tab'&&drawer.matches&&poolOpen){
      const focus=[...pool.querySelectorAll('button:not(:disabled),input,[tabindex="0"]')].filter(n=>n.offsetWidth);
      if(e.shiftKey&&document.activeElement===focus[0]){e.preventDefault();focus.at(-1)?.focus();}
      else if(!e.shiftKey&&document.activeElement===focus.at(-1)){e.preventDefault();focus[0]?.focus();}
    }
  });
  document.addEventListener('click',e=>{
    if(!e.target.closest('#planMenu summary'))menu.open=false;
  });
  phone.addEventListener('change',()=>{expanded=null;state.hoverTeam=null;sync();});

  drawer.addEventListener('change',()=>setPoolOpen(false));
  function updateFlags(card,t,r){
    const flags=card.querySelector('.team-flags'),count=teamSwitchCount(r);
    flags.querySelector('.cross')?.remove();
    flags.querySelector('.warn')?.remove();
    if(count)flags.insertAdjacentHTML('afterbegin','<span class="tag cross">转火 '+count+' 次</span>');
    if(state.waves.some(w=>conflicts(w,t).length))flags.insertAdjacentHTML('beforeend','<span class="tag warn">属性冲突</span>');
  }

  window.plannerUI={showBattle,dashboard,updateFlags,sync,pick,dock,flash,toggleMobile,reveal,holdSelection,hoverAllowed};
  dock();dashboard();showBattle('battle');sync();pick();
})();
