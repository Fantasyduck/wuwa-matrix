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
  let displayed,faceIds=[],configKey,previousScore;
  // 数值立即落定。连续输入时中止上一次高亮，避免动画在输入框后排队。
  function updateReadout(id, value){
    const el=$(id);
    if(el.textContent===value)return;
    const previous=el.textContent;
    el.textContent=value;
    if(!previous || !matrixMotionAllowed() || !el.animate)return;
    el.getAnimations?.().forEach(a=>a.cancel());
    el.animate([{offset:0,color:'var(--readout-flash,#fff2c5)',textShadow:'0 0 12px #ffdc9980'}],
      {duration:370,easing:'ease-out'});
  }

  // 按原图宽高百分比记录眼睛中心。未标注的立绘使用通用取景。
  const portraitFocus={
    1103:[47,33],1104:[62,33],1105:[46,33],1106:[53,41],1107:[52,33],1108:[56,31],1109:[47,34],
    1203:[48,41],1205:[46,32],1206:[47,28],1208:[54,31],1209:[49,32],1210:[47,31],
    1211:[49,31],1212:[52,35],1301:[34,30],1302:[48,32],1303:[55,29],1305:[47,29],
    1307:[47,34],1308:[56,30],1309:[50,31],1310:[44,32],1311:[54,29],1312:[51,33],
    1403:[56,31],1404:[34,30],1406:[50,31],1407:[52,34],1408:[44,32],1409:[51,34],
    1411:[48,32],1413:[55,34],1501:[50,31],1502:[44,32],1503:[51,39],1504:[47,33],1505:[54,34],1508:[56,34],
    1509:[43,32],1510:[55,30],1511:[55,32],1513:[49,34],1602:[44,33],1604:[44,32],1605:[50,31],
    1606:[50,40],1610:[53,33]
  };
  // 高帽、羽饰和长角需要额外的上沿空间。数值为立绘顶部留白占原图高度的比例。
  const crownSpace={
    1108:.04,1206:0,1208:0,1209:.05,1212:0,1213:.07,1306:.07,1308:.07,
    1311:.02,1312:.02,1404:.07,1405:.04,1407:0,1411:.03,1413:0,
    1505:.01,1511:.03,1606:.02
  };
  function stagePortrait(member){
    const art=typeof CHARACTER_DETAILS!=='undefined' && CHARACTER_DETAILS[member.id]?.art;
    const fallback=esc(charIcon(member));
    if(!art)return `<img class="portrait" src="${fallback}" alt="" draggable="false">`;
    const [x,y]=portraitFocus[member.id]||[50,33];
    const crown=crownSpace[member.id]??.1;
    return `<img class="portrait stage-art" src="${esc(art)}" alt="" draggable="false"
      data-fallback="${fallback}" style="--pivot-x:${x}%;--sight:${y/100};--crown:${crown}">`;
  }

  function members(t,changedTeam){
    const ids=t.members.map(m=>m?.id);
    const changedSlots=ids.map((id,i)=>changedTeam||id!==faceIds[i]);
    const change=changedSlots.some(Boolean);
    if(change){
      faceIds=ids;
      $('#haloFaces').innerHTML=t.members.map((m,i)=>{
        const label=m?'查看'+m.name+'配置':'选择第 '+(i+1)+' 位共鸣者';
        const tone=m&&EL_COLOR[m.element];
        return `<button type="button" class="person ${m?'filled':'vacant'}" style="--aura:${tone||'transparent'}"
          data-hslot="${i}" aria-label="${esc(label)}" title="${esc(label)}" draggable="${!!m}">
          ${m?stagePortrait(m):`<span class="invite">${icon('M4 12h16M12 4v16')}</span>`}
          </button>`;
      }).join('');
      if(matrixMotionAllowed()){
        $('#haloFaces').querySelectorAll('.portrait,.invite').forEach((el,i)=>{
          // 换队时角色依次出现，单独换人时只动对应槽位。
          if(!changedSlots[i]||!el.animate)return;
          el.animate([{opacity:.25,translate:'0 8px'}, {opacity:1,translate:'0 0'}],
            {duration:320,delay:changedTeam?42*i:0,fill:'backwards',easing:'cubic-bezier(.18,.74,.24,1)'});
        });
      }
    }
    const credits=t.members.map(m=>{
      if(!m)return '<div class="free-slot"><b>选择共鸣者</b></div>';
      const cfg=roleConfigOf(t,m.id);
      const chain=cfg.chain==null?'—':cfg.chain;
      const refinement=cfg.weapon?.id?cfg.refinement??'—':'—';
      return `<div><b>${elementIcon(m.element)}${esc(m.name)}</b><span title="${esc(cfg.weapon?.name||'未选择武器')}">${chain} 链 ${sparkle} ${refinement} 阶</span></div>`;
    }).join('');
    if(change||configKey!==credits){
      configKey=credits;
      $('#haloCredits').innerHTML=credits;
    }
  }
  const compactScore=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumSignificantDigits:3,useGrouping:false});
  function renderControls(t,changed){
    const label=t.scoreIncludesKillBonus?'实战总分':'预估得分';
    const value=Math.max(0,Number(t.score)||0);
    if(changed||previousScore!==value||document.activeElement!==score)score.value=value||'';
    previousScore=value;
    score.placeholder='0';
    // 超长分数只压缩展示，聚焦编辑和推演仍使用原值。
    const amount=$('#haloAmount'),large=Math.round(value)>=1e7;
    amount.textContent=large?compactScore.format(value):fmt(value);
    amount.classList.toggle('long-score',Math.round(value)>=1e6);
    score.title=(large?fmt(value)+' 分 · ':'')+(t.scoreIncludesKillBonus?'实战总分已含奇藏击杀奖励':'预估得分不含奇藏击杀奖励');
    $('#haloScoreLabel').textContent=label;
    $('#haloMinus').disabled=value<=0;
    const buff=matrixSupport.buffOf(t), picker=$('#haloBuff');
    const supported=matrixSupport.selected(t);
    picker.classList.toggle('is-supported',supported);
    const supportBar=$('#haloSupport');
    supportBar.hidden=!supported;
    if(supported){
      const line=supportPicker.summary(t);
      if(supportBar.dataset.markup!==line){
        supportBar.dataset.markup=line;
        supportBar.innerHTML=line;
      }
    }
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
    updateReadout('#haloPoints',fmt(sim.totalScore));
    $('#haloCount').textContent=state.teams.length;
    $('#haloRosterOpen').disabled=!t;
    $('#haloHero').hidden=$('#haloControls').hidden=!t;
    $('#haloStart').hidden=!!t;
    if(t){
      const index=state.teams.indexOf(t);
      $('#haloName').textContent=t.name;
      $('#haloRank').textContent='TEAM　/　'+pad(index+1)+(t.on?'':'　·　待命');
      updateReadout('#haloDps',roleDps(sim.rec[t.id]?.damage||0));
      members(t,changed);
      renderControls(t,changed);
    }else {$('#haloFlags').textContent='';$('#haloSupport').hidden=true;}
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
    dialog.querySelector('.rd-caption').append(actions);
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
  strip.addEventListener('error',({target:img})=>{
    if(!img.matches('img.portrait'))return;
    if(img.dataset.fallback){
      img.classList.remove('stage-art');
      img.removeAttribute('style');
      img.src=img.dataset.fallback;
      delete img.dataset.fallback;
    }else if(!resourceImageError(img))img.hidden=true;
  },true);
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
  $('#haloSupport').onclick=()=>openBuffDialog(current().id,true);
  $('#haloToggle').onclick=()=>{menu(false);toggleTeam(current().id);};
  $('#haloRemove').onclick=()=>{menu(false);deleteTeam(current().id);};
  document.addEventListener('click',e=>{if(!panel.hidden&&!e.target.closest('#haloOptions,#haloMore'))menu(false);});
  document.addEventListener('keydown',e=>{if(!panel.hidden&&e.key==='Escape'){menu(false);$('#haloMore').focus();}});
  $('#haloAdd').onclick=$('#haloStart').onclick=addTeam;
  $('#haloOverview').onclick=$('#haloTotal').onclick=()=>window.plannerUI.openReport();
  $('#haloMath').onclick=()=>{menu(false);window.plannerUI.openReport(true);};
  $('#haloAtlas').onclick=()=>window.matrixNavigate('boss');
  window.haloStudio={enabled,sync,select,workspace,restoreSlot,reveal,roleActions,current,stagePortrait};
  workspace();
})();
