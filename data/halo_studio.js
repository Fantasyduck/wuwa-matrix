/* 直接从方案和逐波推演中读取编排数据。 */
(()=>{
  const root=$('#haloStudio'), panel=$('#haloOptions'), score=$('#haloScore');
  const enabled=()=>document.body.dataset.workspace==='planner';
  const current=()=>findTeam(state.selectedTeam)||state.teams.find(t=>t.on)||state.teams[0]||null;
  const pad=n=>String(n).padStart(2,'0');
  const icon=(d)=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const sparkle='<svg class="spark" viewBox="0 0 8 12" aria-hidden="true" fill="currentColor"><path d="M4 0Q4 5 8 6Q4 7 4 12Q4 7 0 6Q4 5 4 0"/></svg>';
  const menu=open=>{
    panel.hidden=!open;
    $('#haloMore').setAttribute('aria-expanded',String(open));
  };
  let displayed,faceKey,configKey,previousScore;

  function members(t){
    const faces=JSON.stringify([t.id,t.members.map(m=>m?.id)]);
    const change=faces!==faceKey;
    if(change){
      faceKey=faces;
      $('#haloFaces').innerHTML=t.members.map((m,i)=>{
        const label=m?'查看'+m.name+'配置':'选择第 '+(i+1)+' 位共鸣者';
        const tint=m?EL_COLOR[m.element]:'#63708e';
        return `<button type="button" class="person ${m?'filled':'vacant'}" style="--hue:${tint||'#63708e'}"
          data-hslot="${i}" aria-label="${esc(label)}" title="${esc(label)}" draggable="${!!m}">
          ${m?`<img class="portrait" src="${esc(charIcon(m))}" alt="" draggable="false">`:`<span class="invite">${icon('M4 12h16M12 4v16')}</span>`}
          </button>`;
      }).join('');
      if(matrixMotionAllowed())$('#haloFaces').animate([{opacity:.65,translate:'8px'},{opacity:1,translate:'0'}],{duration:240,easing:'ease-out'});
    }
    const credits=t.members.map(m=>{
      if(!m)return '<div class="free-slot"><b>选择共鸣者</b></div>';
      const cfg=roleConfigOf(t,m.id);
      const chain=cfg.chain==null?'—':cfg.chain;
      const refinement=cfg.weapon?.id?cfg.refinement??'—':'—';
      return `<div><b>${esc(m.name)}</b><span title="${esc(cfg.weapon?.name||'未选择武器')}">${chain} 链 ${sparkle} ${refinement} 阶</span></div>`;
    }).join('');
    if(change||configKey!==credits){
      configKey=credits;
      $('#haloCredits').innerHTML=credits;
    }
  }
  function renderControls(t,changed){
    const label=t.scoreIncludesKillBonus?'实战总分':'预估得分';
    const value=Math.max(0,Number(t.score)||0);
    if(changed||previousScore!==value||document.activeElement!==score)score.value=value||'';
    previousScore=value;
    score.placeholder='0';
    $('#haloAmount').textContent=fmt(value);
    score.title=t.scoreIncludesKillBonus?'实战总分已含奇藏击杀奖励':'预估得分不含奇藏击杀奖励';
    $('#haloScoreLabel').textContent=label;
    $('#haloMinus').disabled=value<=0;
    const buff=state.buffs.find(b=>b.id===t.buff), picker=$('#haloBuff');
    const html=buffButtonHTML(buff);
    if(picker.dataset.buffMarkup!==html){
      picker.dataset.buffMarkup=html;
      picker.innerHTML=html;
      picker.title=buff?fillDesc(buff):'选择增幅回路';
      picker.setAttribute('aria-label','增幅回路 · '+(buff?.name||'未选择'));
    }
    const pos=state.teams.indexOf(t);
    $('#haloUp').disabled=pos===0;
    $('#haloDown').disabled=pos===state.teams.length-1;
    for(const select of positions){
      if(select.length!==state.teams.length)select.innerHTML=state.teams.map((_,i)=>`<option value="${i}">第 ${i+1} 位</option>`).join('');
      select.value=pos;
      select.disabled=state.teams.length<2;
    }
    $('#haloToggle').textContent=t.on?'设为待命':'设为上场';
    $('#haloMath').hidden=!t.on;
    const flags=[],used=fatigueMap();
    if(t.on&&t.members.some(m=>m&&used[m.id]>fatigueLimitOf(m.id)))flags.push('疲劳超限');
    if(t.on&&state.waves.some(w=>conflicts(w,t).length))flags.push('属性冲突');
    $('#haloFlags').textContent=flags.join('　');
  }
  function sync(){
    if(!enabled())return;
    const t=current(),sim=simOf(),changed=displayed!==t?.id;
    if(changed)menu(false);
    displayed=t?.id;
    $('#haloPoints').textContent=fmt(sim.totalScore);
    $('#haloCount').textContent=state.teams.length;
    $('#haloRosterOpen').disabled=!t;
    $('#haloHero').hidden=$('#haloControls').hidden=!t;
    $('#haloStart').hidden=!!t;
    if(t){
      const index=state.teams.indexOf(t);
      $('#haloName').textContent=t.name;
      $('#haloRank').textContent='TEAM　/　'+pad(index+1)+(t.on?'':'　·　待命');
      $('#haloDps').textContent=roleDps(sim.rec[t.id]?.damage||0);
      members(t);
      renderControls(t,changed);
    }else $('#haloFlags').textContent='';
    window.haloRail.sync(t,sim);
    window.haloBattle.sync(t,sim);
  }
  function select(id){
    if(!findTeam(id))return;
    state.selectedTeam=id;
    sync();
  }
  function workspace(){
    if($('#haloRoster').open)$('#haloRoster').close();
    menu(false);
    window.plannerUI.pick();
    sync();
  }
  function restoreSlot(tid,si){
    if(current()?.id===tid)root.querySelector(`[data-hslot="${si}"]`)?.focus({preventScroll:true});
  }
  function reveal(){
    $('#haloHero').scrollIntoView({block:'nearest',behavior:matrixMotionAllowed()?'smooth':'instant'});
    restoreSlot(current()?.id,0);
  }
  function pick(si){
    const t=current();
    if(!t)return;
    if(ROLE_DIALOG)closeRoleDialog();
    closeTeamPop();
    state.selectedTeam=t.id;
    pendingCharSlot={tid:t.id,si,replace:!!t.members[si]};
    pickedChar=null;pickedBoss=null;
    setPoolOpen(true);
  }
  function roleActions(dialog,t,cid){
    if(!enabled()||current()?.id!==t.id)return;
    const si=t.members.findIndex(m=>m?.id===cid);
    if(si<0)return;
    const actions=document.createElement('div');
    actions.className='halo-role-actions';
    actions.innerHTML='<button type="button">'+icon('M4 8h16l-4-4M20 16H4l4 4')+'替换角色</button><button type="button">'+icon('M5 12h14')+'移出队伍</button>';
    dialog.querySelector('.role-hero').after(actions);
    actions.firstElementChild.onclick=()=>pick(si);
    actions.lastElementChild.onclick=()=>{
      closeRoleDialog();
      removeTeamMember(t.id,si);
      restoreSlot(t.id,si);
    };
  }
  $('#haloHero').addEventListener('click',event=>{
    const b=event.target.closest('[data-hslot]'),t=current();
    if(!b||!t)return;
    const si=Number(b.dataset.hslot),m=t.members[si];
    if(m)openRoleDialog(t.id,m.id);
    else pick(si);
  });
  const strip=$('#haloFaces');
  strip.ondragstart=e=>{
    const from=e.target.closest('.person.filled');
    if(!from)return;
    e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/halo-slot',from.dataset.hslot);
  };
  strip.ondragover=e=>{if(e.dataTransfer.types.includes('text/halo-slot'))e.preventDefault();};
  strip.ondrop=e=>{
    const from=e.dataTransfer.getData('text/halo-slot'),to=e.target.closest('.person')?.dataset.hslot;
    if(!/^[0-2]$/.test(from)||to==null)return;
    e.preventDefault();
    const id=current().id;
    moveChar(id,Number(from),id,Number(to));
  };
  function setScore(value){
    const t=current();
    if(!t)return;
    editTeamScore(t.id,value);
  }
  score.onfocus=()=>score.select();
  score.oninput=()=>{
    if(score.valueAsNumber<0)score.value=0;
    previousScore=Number(score.value)||0;
    setScore(score.value);
  };
  score.onblur=()=>{score.value=Number(current()?.score)||'';};
  $('#haloPlus').onclick=()=>setScore((Number(current().score)||0)+100);
  $('#haloMinus').onclick=()=>setScore(Math.max(0,current().score-100));
  $('#haloBuff').onclick=()=>openBuffDialog(current().id);
  const shift=step=>moveTeamTo(current().id,state.teams.indexOf(current())+step);
  $('#haloUp').onclick=()=>shift(-1);
  $('#haloDown').onclick=()=>shift(1);
  const positions=[$('#haloPosition'),$('#haloMovePosition')];
  for(const select of positions)select.onchange=()=>{
    if(!panel.hidden){menu(false);$('#haloMore').focus({preventScroll:true});}
    moveTeamTo(current().id,Number(select.value));
  };
  $('#haloMore').onclick=()=>menu(panel.hidden);
  $('#haloToggle').onclick=()=>{menu(false);toggleTeam(current().id);};
  $('#haloRemove').onclick=()=>{menu(false);deleteTeam(current().id);};
  document.addEventListener('click',e=>{if(!panel.hidden&&!e.target.closest('#haloOptions,#haloMore'))menu(false);});
  document.addEventListener('keydown',e=>{if(!panel.hidden&&e.key==='Escape'){menu(false);$('#haloMore').focus();}});
  $('#haloAdd').onclick=$('#haloStart').onclick=addTeam;
  $('#haloOverview').onclick=$('#haloTotal').onclick=()=>window.plannerUI.openReport();
  $('#haloMath').onclick=()=>{menu(false);window.plannerUI.openReport(true);};
  $('#haloAtlas').onclick=()=>window.matrixNavigate('boss');
  window.haloStudio={enabled,sync,select,workspace,restoreSlot,reveal,roleActions,current};
  workspace();
})();
