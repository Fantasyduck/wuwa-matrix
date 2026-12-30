/* 编排页的选人抽屉和战局总览，数据只来自当前推演。 */
(()=>{
  const panel=$('#colWaves'),pool=$('#colPool'),menu=$('#planMenu'),scrim=$('#reportScrim');
  let returnSlot,returnFocus,sort='score';
  const compact=n=>n>=1e8?(n/1e8).toFixed(2)+' 亿':n>=1e4?(n/1e4).toFixed(2)+' 万':fmt(n);
  function pick(){
    const target=pendingCharTarget(),status=$('#pickStatus');
    pool.inert=!poolOpen;
    status.hidden=!target;
    if(target){
      returnSlot=target;
      status.firstElementChild.textContent=(target.replace?'替换角色':'选择角色')+' · 第 '+(state.teams.indexOf(findTeam(target.tid))+1)+' 队 / 位置 '+(target.si+1);
    }
    if(poolOpen&&!pool.contains(document.activeElement))$('#closePool').focus({preventScroll:true});
    if(!poolOpen&&returnSlot){
      window.haloStudio?.restoreSlot?.(returnSlot.tid,returnSlot.si);
      returnSlot=null;
    }
  }
  $('#cancelPick').onclick=$('#closePool').onclick=()=>{pickedChar=null;setPoolOpen(false);};
  pool.addEventListener('click',e=>{
    if(e.target.id!=='clearFilters')return;
    Object.assign(state.filters,{el:'全部',rank:'全部',q:''});
    $('#search').value='';KURO.hideUnowned=false;renderElChips();renderPool();markPicked();
  });
  function showBattle(pane,view=panel.dataset.view){
    panel.dataset.pane=pane;
    panel.dataset.view=view;
    panel.querySelectorAll('#battleTabs button,#bloodSwitch button').forEach(b=>{
      b.setAttribute('aria-pressed',String(b.dataset.pane===pane||b.dataset.view===view));
    });
    if(panel.hidden)return;
    panel.scrollTop=0;
    const box=$(pane==='intel'?'#battleIntel':pane==='rank'?'#contribution':view==='wave'?'#waves':'#hpOverview');
    if(matrixMotionAllowed())box.animate([{opacity:.4,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:220});
  }
  function breakdown(){
    const team=window.haloStudio?.current?.(),record=team&&simOf().rec[team.id];
    const section=$('#reportTeam');
    section.hidden=!record;
    if(!record)return;
    section.querySelector('summary').innerHTML=`<strong>${esc(team.name)}</strong><span>得分明细</span>
      <b>${fmt(record.score)} <small>分</small></b>`;
    const hit=state.waves.filter(w=>record.perWave[w.id]>1e-6);
    $('#reportBreakdown').innerHTML=teamPreviewHTML(team,record,hit,false,true);
  }
  function openReport(math=false){
    if(!panel.hidden)return;
    returnFocus=math?$('#haloMore'):document.activeElement;
    panel.hidden=scrim.hidden=false;
    breakdown();
    $('#reportTeam').open=math;
    showBattle('battle','round');
    if(matrixMotionAllowed())panel.animate([{opacity:0,transform:'translateX(22px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'});
    $('#reportClose').focus({preventScroll:true});
  }
  function closeReport(){
    if(panel.hidden)return;
    panel.hidden=scrim.hidden=true;
    returnFocus?.focus({preventScroll:true});
    returnFocus=null;
  }
  $('#reportClose').onclick=scrim.onclick=closeReport;
  $('#battleTabs').onclick=e=>{if(e.target.dataset.pane)showBattle(e.target.dataset.pane);};
  $('#bloodSwitch').onclick=e=>{if(e.target.dataset.view)showBattle('battle',e.target.dataset.view);};
  $('#rankSwitch').onclick=e=>{if(e.target.dataset.sort){sort=e.target.dataset.sort;rankTeams();}};
  $('#contrib').onclick=e=>{
    const row=e.target.closest('[data-order]');
    const t=row&&simOf().active[Number(row.dataset.order)];
    if(!t)return;
    closeReport();
    window.haloStudio.select(t.id);
    $('#haloHero').scrollIntoView({block:'nearest',behavior:matrixMotionAllowed()?'smooth':'instant'});
    $('#haloScore').focus({preventScroll:true});
  };
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||ROLE_DIALOG||BUFF_DIALOG||BOSS_DIALOG)return;
    if(e.key==='Escape'){
      if(!panel.hidden){e.preventDefault();closeReport();}
      if(menu.open){menu.open=false;menu.querySelector('summary').focus();}
      return;
    }
    if((e.key==='Enter'||e.key===' ')&&e.target.matches('#pool .unit:not(.exhausted)')){e.preventDefault();e.target.click();}
    const modal=poolOpen?pool:!panel.hidden?panel:null;
    if(e.key!=='Tab'||!modal)return;
    const focus=[...modal.querySelectorAll('summary,button:not(:disabled),input,select,[tabindex="0"]')].filter(n=>n.getClientRects().length);
    if(e.shiftKey&&e.target===focus[0]){e.preventDefault();focus.at(-1)?.focus();}
    else if(!e.shiftKey&&e.target===focus.at(-1)){e.preventDefault();focus[0]?.focus();}
  });
  document.addEventListener('click',e=>{if(!e.target.closest('#planMenu summary'))menu.open=false;});
  function rankTeams(){
    const sim=simOf(),box=$('#contrib');
    $('#rankSwitch').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sort===sort)));
    const rows=[...box.querySelectorAll('.row')].map(node=>{
      const i=Number(node.dataset.order);
      const t=sim.active[i],r=sim.rec[t.id];
      return {node,r,i,value:sort==='score'?r.score:r.damage};
    }).sort((a,b)=>b.value-a.value||a.i-b.i);
    const total=rows.reduce((n,row)=>n+row.value,0);
    rows.forEach(({node,value,r},index)=>{
      const pct=total?value/total*100:0;
      const metrics={score:fmt(r.score)+' 分',damage:compact(r.damage)+' 伤害',dps:roleDps(r.damage)+' w/s'};
      node.querySelector('.rank-place').textContent=String(index+1).padStart(2,'0');
      node.querySelector('.sc').textContent=metrics[sort];
      node.querySelector('.share i').style.setProperty('--share',pct+'%');
      node.querySelector('.share span').textContent=pct.toFixed(1)+'%';
      node.querySelector('.share b').textContent=Object.keys(metrics).filter(k=>k!==sort).map(k=>metrics[k]).join(' · ');
      box.append(node);
    });
  }
  function dashboard(){
    const sim=simOf(),total=sim.totalScore,started=sim.active.some(t=>Number(t.score)>0);
    const w=state.waves.find(w=>sim.hp[w.id]>1e-6)||state.waves.at(-1);
    const enemy=w?.enemies?.[0],art=typeof MATRIX_BOSS_DETAILS!=='undefined'&&MATRIX_BOSS_DETAILS[state.stageId]?.[enemy?.wid];
    const src=art?.art||enemy?.icon||art?.background;
    const img=$('#battleArt');img.hidden=!src;
    if(src&&img.getAttribute('src')!==src){
      img.src=src;
      img.classList.toggle('portrait-fallback',!art?.art);
      if(matrixMotionAllowed())img.animate([{opacity:0},{opacity:.95}],320);
    }
    $('#battleStage').textContent=[state.period.season?.tag,enemy?.name].filter(Boolean).join(' · ');
    const tiers=(state.period.scoreLevelRule||[]).map(x=>Number(x.value)).filter(x=>x>0).sort((a,b)=>a-b);
    const track=$('.tier-track'),goal=tiers.at(-1);
    const next=tiers.find(x=>x>total);
    const hint=$('#tierHint');
    hint.title=hint.textContent;
    if(started&&next)hint.textContent='距 '+fmt(next)+' 档还差 '+fmt(next-total)+' 分';
    track.hidden=!goal;track.firstElementChild.style.width=(goal?Math.min(100,total/goal*100):0)+'%';
    track.title=tiers.map(fmt).join(' / ');
    $('#intel').querySelectorAll('[data-threshold]').forEach(n=>n.classList.toggle('ok',total>=Number(n.dataset.threshold)));
    const level=tiers.filter(x=>total>=x).length;
    if(level>Number(track.dataset.level)&&matrixMotionAllowed())track.animate([{boxShadow:'0 0 12px #ffe29a'},{boxShadow:'none'}],600);
    track.dataset.level=level;
    const dmg=$('#sumStats .stat:last-child b');
    dmg.title=fmt(sim.totalDamage);dmg.textContent=compact(sim.totalDamage);
    rankTeams();
    if(!panel.hidden)breakdown();
  }
  window.plannerUI={openReport,closeReport,showBattle,dashboard,pick};
  dashboard();pick();
})();
