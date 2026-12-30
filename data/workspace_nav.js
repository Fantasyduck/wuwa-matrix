/* Local catalog and presentation-only page routing. No game credentials are transmitted here. */
(()=>{
  const nav=document.getElementById('workspaceNav'),show=document.getElementById('workspaceNavShow');
  if(!nav)return;
  const small=matchMedia('(max-width:899px)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let active='planner',collapsed=false,atlasObserver=null,libraryKind='character',dialogFocus=null,filterValue='',rarityValue='';
  const searches=new Map();
  const search=document.getElementById('librarySearch');
  const skin=w=>Boolean(WEAPON_DETAILS[w.id]?.skin);
  let returnCard='',bossOrigin='planner';
  const scrolls={planner:0,library:0,personal:0,boss:0,character:0},routes={planner:'#planner',library:'#library',personal:'#personal',boss:'#boss-info'};
  const animate=el=>{if(!reduced.matches&&el?.animate)el.animate([{opacity:.35,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.22,1,.36,1)'});};
  function renderWaveReference(stage){
    const panel=document.getElementById('waveReference');
    const rounds=realTableForStage(stage)?.singularity?.rounds||[];
    const last=rounds.at(-1)?.waves.at(-1);
    panel.hidden=!last || !Number.isFinite(last.totalScore);
    if(panel.hidden){panel.open=false;return;}
    const names=new Map(stage.waves.map(b=>[b.id,b.name]));
    document.getElementById('waveReferenceRows').innerHTML=rounds.map(r=>r.waves.map(w=>
      `<tr class="${w.chest?'is-chest':''}"><th scope="row">R${r.round} · ${w.wave}</th><td>${esc(names.get(w.enemies[0].wid))}</td><td>${fmt(w.hp)}</td><td>${fmt(w.totalHp)}</td><td>${fmt(w.score)}</td><td>${fmt(w.totalScore)}</td></tr>`
    ).join('')).join('');
  }
  function currentBosses(){
    const seen=new Set();
    return (MX_STAGES[state.stageId]?.waves||[]).filter(b=>{
      const id=String(b.monsterId);
      if(seen.has(id))return false;
      seen.add(id);
      return true;
    });
  }
  const atlas=document.getElementById('bossAtlas'),jump=document.getElementById('bossJump');
  const header=document.querySelector('body>header');
  let atlasStage,atlasRows=[],currentLink,scrollFrame;
  function trackBoss(){
    scrollFrame=0;
    if(active!=='boss'||!atlasRows.length)return;
    const top=header.offsetHeight+jump.offsetHeight;
    const line=top+Math.min(170,Math.max(10,(innerHeight-top)*.25));
    const atEnd=scrollY+innerHeight>=document.documentElement.scrollHeight-2;
    let link=jump.firstElementChild;
    for(const {button,row} of atlasRows){
      if(!atEnd&&row.getBoundingClientRect().top>line)break;
      link=button;
    }
    if(link!==currentLink){
      currentLink?.removeAttribute('aria-current');
      link.setAttribute('aria-current','location');
      currentLink=link;
    }
  }
  function sizeAtlas(){
    if(active!=='boss')return;
    atlas.style.setProperty('--atlas-top',header.offsetHeight+'px');
    atlas.style.setProperty('--atlas-nav',jump.offsetHeight+'px');
    trackBoss();
  }
  function locateBoss(id,instant=false){
    const target=document.getElementById('atlasBoss-'+id);
    if(!target)return;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior:instant||reduced.matches?'instant':'smooth'});
    trackBoss();
  }
  jump.onclick=e=>{
    const btn=e.target.closest('[data-jump]');
    if(btn)locateBoss(btn.dataset.jump);
  };
  window.addEventListener('scroll',()=>{
    if(active==='boss'&&!scrollFrame)scrollFrame=requestAnimationFrame(trackBoss);
  },{passive:true});
  if(window.ResizeObserver){
    const observer=new ResizeObserver(sizeAtlas);
    observer.observe(header);observer.observe(jump);
  }else window.addEventListener('resize',sizeAtlas);

  window.renderBossAtlas=()=>{
    if(active!=='boss')return;
    const stage=MX_STAGES[state.stageId];
    if(atlasStage===stage&&atlasRows.length){sizeAtlas();return;}
    atlasStage=stage;
    const bosses=currentBosses();
    document.getElementById('bossAtlasPeriod').textContent=state.period.label||stage?.name||'';
    renderWaveReference(stage);
    jump.innerHTML=bosses.map(b=>{
      const portrait=bossPortrait({...b,wid:b.id,icon:b.iconUrl||'assets/matrix/'+b.icon+'.webp'});
      return `<button type="button" data-jump="${b.id}" aria-controls="atlasBoss-${b.id}" title="${esc(b.name)}"><img alt="" src="${esc(portrait)}" draggable="false" onerror="if(!resourceImageError(this))this.hidden=true"><span>${esc(b.name)}</span></button>`;
    }).join('');
    document.getElementById('bossAtlasRows').innerHTML=bosses.map((b,index)=>{
      const entry=typeof MATRIX_BOSS_DETAILS!=='undefined'?MATRIX_BOSS_DETAILS[String(state.stageId)]?.[String(b.id)]:null;
      const valid=entry && String(entry.monsterId)===String(b.monsterId);
      const icon=b.iconUrl || (b.icon?'assets/matrix/'+b.icon+'.webp':'');
      const art=valid && entry.art || icon,background=valid && entry.background || art;
      return `<article class="atlas-boss ${valid&&entry.art?"":"icon-only"}" tabindex="-1" id="atlasBoss-${b.id}" style="--row:${index};--boss-tone:${EL_COLOR[b.res?.[0]]||'#dfbd85'}">
        <div class="atlas-backdrop" aria-hidden="true">${background?`<img src="${esc(background)}" alt="" loading="lazy" onerror="this.hidden=true">`:''}</div>
        <div class="atlas-art">${art?`<img src="${esc(art)}" alt="${esc(b.name)}" loading="lazy" onerror="if(!resourceImageError(this))this.hidden=true">`:''}<span class="atlas-index">${String(index+1).padStart(2,'0')}</span></div>
        <div class="atlas-copy"><div class="atlas-boss-heading"><h2>${esc(b.name)}</h2><div class="atlas-res">${bossResistanceHTML(b.res)}</div></div>${bossHandbookHTML({...b,wid:b.id})}</div>
      </article>`;
    }).join('');
    atlasRows=[...jump.children].map(button=>({button,row:document.getElementById(button.getAttribute('aria-controls'))}));
    sizeAtlas();
    atlasObserver?.disconnect();
    if(!reduced.matches && typeof IntersectionObserver==='function'){
      atlasObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
        if(entry.isIntersecting){animate(entry.target);atlasObserver.unobserve(entry.target);}
      }),{threshold:.12});
      document.querySelectorAll('.atlas-boss').forEach(row=>atlasObserver.observe(row));
    }
  };
  // 分区只切换可见性，保留折线图选点、搜索条件和展开的队伍。
  const tabs=document.getElementById('personalTabs');
  const entries=[...tabs.querySelectorAll('[role=tab]')];
  const railStats=document.getElementById('personalRailStats');
  const counters=document.getElementById('trainingStats');
  const localPlan=document.getElementById('personalLocal');
  const localOpen=document.getElementById('localPlanOpen');
  const localRoute=document.getElementById('localBossRoute');
  const targets=document.getElementById('personalTargets');
  const localLineup=document.getElementById('localLineup');
  const horizontalTabs=matchMedia('(max-width: 820px)');
  const orientTabs=()=>tabs.setAttribute('aria-orientation',horizontalTabs.matches?'horizontal':'vertical');
  horizontalTabs.addEventListener('change',orientTabs);
  orientTabs();
  railStats.append(counters);
  function placeRoute(){
    if(!localPlan.hidden){
      if(localRoute.parentNode!==localPlan)localLineup.before(localRoute);
    }else if(!targets.hidden&&localRoute.parentNode!==targets)targets.append(localRoute);
  }
  function showPanel(tab){
    if(tab.getAttribute('aria-selected')==='true')return;
    for(const item of entries){
      const current=item===tab;
      item.setAttribute('aria-selected',String(current));
      item.tabIndex=current?0:-1;
      document.getElementById(item.getAttribute('aria-controls')).hidden=!current;
    }
    if(tab.id==='trainingTab')document.getElementById('trainingLeaders').after(counters);
    else railStats.append(counters);
    placeRoute();
    window.scrollTo({top:0,behavior:'instant'});
    animate(document.getElementById(tab.getAttribute('aria-controls')));
  }
  tabs.addEventListener('click',e=>{
    const tab=e.target.closest('[role=tab]');
    if(tab)showPanel(tab);
  });
  tabs.addEventListener('keydown',e=>{
    const [prev,next]=horizontalTabs.matches?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'];
    const index=entries.indexOf(e.target);
    if(index<0||![prev,next,'Home','End'].includes(e.key))return;
    e.preventDefault();
    const tab=entries[e.key==='Home'?0:e.key==='End'?entries.length-1:(index+(e.key===next?1:-1)+entries.length)%entries.length];
    tab.focus({preventScroll:true});
    showPanel(tab);
  });

  localOpen.onclick=()=>window.matrixNavigate('planner');
  localRoute.onclick=e=>{
    const boss=e.target.closest('[data-local-foe]');
    if(boss)window.matrixNavigate('boss',{focusId:boss.dataset.localFoe});
  };
  localLineup.onclick=e=>{
    const row=e.target.closest('[data-local-team]');
    if(!row)return;
    const team=state.teams.find(t=>String(t.id)===row.dataset.localTeam);
    if(!team)return;
    window.matrixNavigate('planner');
    window.haloStudio.select(team.id);
    window.haloStudio.reveal();
  };
  let localRows='';
  function renderLocalPlan(){
    const sim=simOf(),hasDraft=sim.active.some(t=>t.score||t.members.some(Boolean));
    document.getElementById('localCount').textContent=hasDraft?sim.active.length:'';
    document.getElementById('localPlanTitle').textContent=hasDraft?'本机编排':'当期目标';
    localOpen.textContent=hasDraft?'继续编排':'前往编排';
    const summary=document.getElementById('localPlanSummary');
    summary.hidden=!hasDraft;
    summary.innerHTML=hasDraft?`<span>最终估计得分 <b>${fmt(sim.totalScore)}</b></span><span>推演击杀 <b>${countKilled(sim)}</b></span>`:'';
    const rows=hasDraft?`<div class="matrix-teams-heading"><h3>上场顺序</h3><span>预计得分</span></div>`+sim.active.map((t,i)=>{
      const members=t.members.filter(Boolean);
      const names=members.map(m=>characterLabel(m)).join(' · ')||'尚未选择共鸣者';
      return `<button type="button" data-local-team="${esc(t.id)}">
        <span class="matrix-team-order">${String(i+1).padStart(2,'0')}</span>${matrixParty(members)}
        <span class="matrix-team-name"><strong>${esc(t.name)}</strong><small>${esc(names)}</small></span>
        <b>${fmt(sim.rec[t.id].score)}<small> 分</small></b><span class="matrix-team-chevron"></span></button>`;
    }).join(''):'';
    if(localRows!==rows){localLineup.innerHTML=rows;localRows=rows;}
    placeRoute();
    if(localRoute.dataset.stage===String(state.stageId))return;
    localRoute.dataset.stage=String(state.stageId);
    localRoute.innerHTML=currentBosses().map(boss=>{
      const src=bossPortrait({...boss,wid:boss.id,icon:boss.iconUrl||'assets/matrix/'+boss.icon+'.webp'});
      return `<button type="button" data-local-foe="${esc(boss.id)}" aria-label="查看${esc(boss.name)}情报">
        <img src="${esc(src)}" alt="" onerror="if(!resourceImageError(this))this.hidden=true">
        <span>${esc(boss.name)}</span></button>`;
    }).join('');
  }
  window.renderPersonalDashboard=()=>{
    if(active!=='personal')return;
    window.trainingOverview?.render();
    const box=document.getElementById('personalAccountSummary');
    const count=(KURO.ownedIds||[]).length||(KURO.ownedNames||[]).length;
    const cached=ROLE_CACHE.account===roleAccountKey()?Object.keys(ROLE_CACHE.roles||{}).length:0;
    const linked=Boolean(KURO.user&&KURO_CRED.token);
    const name=KURO.user?.roleName||KURO.user?.nickname||KURO.user?.name;
    const level=Number(KURO.user?.level);
    const world=Number(KURO.user?.worldLevel);
    const expired=linked&&matrixLoginExpired();
    const teamCount=state.teams.filter(t=>t.on).length;
    document.getElementById('activePlan').innerHTML=`<span>${esc(state.period.label||'当前编排')}</span><span>${teamCount} 队上场</span>`;
    const mode=ACCOUNT_MATRIX.account===roleAccountKey()?ACCOUNT_MATRIX.data?.mode:null;
    const season=matrixSeasonInfo();
    document.getElementById('personalSeason').textContent=[season.tag,season.mode].filter(Boolean).join('　/　');
    document.getElementById('personalTheme').textContent=season.theme||state.period.label||'矩阵实战';
    document.getElementById('battleCount').textContent=mode?.hasRecord?mode.teams.length:'';
    document.getElementById('rosterCount').textContent=count||'';
    targets.hidden=!!mode?.hasRecord;
    renderLocalPlan();
    const action=document.getElementById('personalKuro');
    action.textContent=linked?'管理账号':'连接库街区';
    action.classList.toggle('is-connect',!linked);
    box.innerHTML=`<h2 id="personalName">${esc(name||'鸣潮账号')}${linked&&level>0?`<small>Lv. ${level}</small>`:''}</h2>
      <span class="account-state ${expired?'expired':linked?'connected':''}">${expired?'登录过期':linked?'库街区已连接':count?'本机缓存':'未连接'}</span>`;
    document.getElementById('personalCollection').innerHTML=linked||count?
      `<span>已拥有 <b>${count}</b></span><span>已读取 <b>${cached}</b></span>${world>0?`<span>索拉等阶 <b>${world}</b></span>`:''}`:
      '<p>登录凭据仅保存在本机</p>';
  };
  function sync(){
    document.body.dataset.workspace=active;delete document.body.dataset.mobilePanel;
    ['bossAtlas','libraryPage','personalPage','characterPage'].forEach((id,i)=>document.getElementById(id).hidden=active!==['boss','library','personal','character'][i]);
    const page=active==='boss'?bossOrigin:active==='character'?'library':active;
    nav.querySelectorAll('[data-workspace]').forEach(b=>{if(b.dataset.workspace===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    nav.classList.toggle('collapsed',collapsed);nav.inert=collapsed;nav.setAttribute('aria-hidden',String(collapsed));show.hidden=!collapsed;show.setAttribute('aria-expanded',String(!collapsed));

  }
  window.matrixNavigate=(view,options={})=>{
    if(['pool','teams','waves'].includes(view))view='planner';
    if(!routes[view] && view!=='character')return;
    const changed=active!==view;
    if(changed){
      scrolls[active]=window.scrollY;
      document.getElementById('libraryDialog').hidden=true;
      closeTeamPop();
      if(ROLE_DIALOG)closeRoleDialog();
      if(BOSS_DIALOG)closeBossDialog();
      if(BUFF_DIALOG)closeBuffDialog();
      if(!document.getElementById('kuroDlg').hidden)setKuroOpen(false);
      if(document.getElementById('posterDlg').open)window.setPosterOpen(false);
      setPoolOpen(false);
    }
    if(changed&&view==='boss')bossOrigin=['personal','library'].includes(active)?active:'planner';
    if(view==='boss')document.getElementById('bossAtlasBack').textContent={library:'返回图鉴',personal:'返回个人中心',planner:'返回编排'}[bossOrigin];
    if(changed&&view==='character')scrolls.character=0;
    active=view;sync();window.haloStudio?.workspace?.();
    const route=view==='character'?'#character/'+window.ARCHIVE_CHARACTER_ID:routes[view];
    if(options.history!==false && location.hash!==route)history.pushState(null,'',new URL(route,location.href).href);
    if(view==='boss')window.renderBossAtlas();
    if(view==='library')renderLibrary();
    if(view==='character' && window.renderCharacterArchive)window.renderCharacterArchive();
    if(view==='personal')renderAccountMatrix();
    if(changed)window.scrollTo({top:scrolls[view]||0,behavior:'instant'});
    if(changed&&view==='library'&&returnCard){
      document.querySelector('[data-archive-id="'+returnCard+'"]')?.focus({preventScroll:true});
      returnCard='';
    }
    if(view!=='boss')animate(document.getElementById({planner:'haloStudio',library:'libraryPage',personal:'personalPage',boss:'bossAtlas',character:'characterPage'}[view]));
    if(view==='boss'){
      if(options.focusId)locateBoss(options.focusId,changed);
      else trackBoss();
    }
  };
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-workspace]');if(b)window.matrixNavigate(b.dataset.workspace);});
  document.getElementById('workspaceNavHide').onclick=()=>{collapsed=true;sync();show.focus({preventScroll:true});};
  show.onclick=()=>{collapsed=false;sync();nav.querySelector('[aria-current]').focus({preventScroll:true});};
  document.getElementById('bossAtlasBack').onclick=()=>window.matrixNavigate(bossOrigin);
  document.getElementById('personalKuro').onclick=()=>setKuroOpen(true);
  window.addEventListener('resize',sync,{passive:true});
  small.addEventListener('change',()=>{setPoolOpen(false);sync();});
  const categories={character:['冷凝','热熔','导电','气动','衍射','湮灭'],weapon:['长刃','迅刀','佩枪','臂铠','音感仪'],boss:['冷凝','热熔','导电','气动','衍射','湮灭']};
  function renderFilters(){
    const options=['',...categories[libraryKind]];
    if(libraryKind==='weapon')options.push('投影');
    const ranks=libraryKind==='character'?['5','4']:['5','4','3','2','1'];
    document.getElementById('libraryFilter').innerHTML=options.map(value=>`<button type="button" data-archive-filter="${esc(value)}" aria-pressed="${filterValue===value}" style="--filter-color:${EL_COLOR[value]||'#8b729c'}">${libraryKind==='weapon'&&value?'<i aria-hidden="true"></i>':libraryKind==='boss'?resistanceIcon(value):elementIcon(value)}${esc(value||'全部')}</button>`).join('');
    document.getElementById('libraryRarity').innerHTML=[['','全部星级'],...ranks.map(n=>[n,n+' 星'])].map(([v,name])=>`<button type="button" data-archive-rarity="${v}" aria-pressed="${rarityValue===v}">${name}</button>`).join('');
    document.getElementById('libraryRarity').hidden=libraryKind==='boss'||filterValue==='投影';
  }
  function resetFilters(){filterValue='';rarityValue='';renderFilters();}
  function libraryItems(){
    if(libraryKind==='character')return CHARACTERS;
    if(libraryKind==='weapon')return WEAPONS;
    return currentBosses();
  }
  function itemIcon(item){if(libraryKind==='character')return charIcon(item);if(libraryKind==='weapon')return 'assets/weapon/'+item.id+'.webp';const detail=MATRIX_BOSS_DETAILS[String(state.stageId)]?.[String(item.id)];return detail?.art||('assets/matrix/'+item.icon+'.webp');}
  function renderLibrary(){
    const query=document.getElementById('librarySearch').value.trim().toLowerCase(),filter=filterValue,rank=rarityValue;
    const items=libraryItems().filter(item=>!query||String(libraryKind==='character'?characterLabel(item):item.name).toLowerCase().includes(query)||String(item.en||'').toLowerCase().includes(query)).filter(item=>!filter||(libraryKind==='weapon'?(filter==='投影'?skin(item):item.type===filter):libraryKind==='boss'?(item.res||[]).includes(filter):item.element===filter)).filter(item=>!rank||String(item.rank)===rank&&(libraryKind!=='weapon'||!skin(item)));
    const projections=WEAPONS.filter(skin).length;
    document.querySelector('.library-counts').innerHTML=[[CHARACTERS.length,'共鸣者'],[WEAPONS.length-projections,'武器'],[projections,'投影'],[currentBosses().length,'当期 BOSS']].map(([n,label])=>`<span>${n}<small>${label}</small></span>`).join('');
    document.getElementById('libraryReset').disabled=!(query||filter||rank);
    document.getElementById('libraryGrid').dataset.kind=libraryKind;
    document.getElementById('libraryResultsCount').textContent=items.length+' 条档案';
    document.querySelectorAll('[data-library-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.libraryKind===libraryKind)));
    document.getElementById('libraryGrid').innerHTML=items.map(item=>`<button type="button" class="archive-card ${libraryKind}" data-archive-id="${item.id}" style="--archive-color:${EL_COLOR[item.element||item.res?.[0]]||'#baa172'}"><div class="archive-art"><img src="${esc(itemIcon(item))}" alt="${esc(item.name)}" loading="lazy" onerror="if(!resourceImageError(this))this.hidden=true">${libraryKind==='weapon'&&skin(item)?'<span class="archive-rarity projection">投影</span>':item.rank?`<span class="archive-rarity">${'★'.repeat(item.rank)}</span>`:''}</div><div class="archive-caption"><small>${libraryKind==='boss'?bossResistanceHTML(item.res):libraryKind==='weapon'?esc(item.type):elementIcon(item.element)+esc(item.element)}</small><b>${esc(libraryKind==='character'?characterLabel(item):item.name)}</b><span>${esc(libraryKind==='character'?item.weapon:libraryKind==='weapon'?(skin(item)?'外观':WEAPON_DETAILS[item.id]?.stats?.['90']?.[1]?.Name||'武器'):'查看特性 ↗')}</span></div></button>`).join('')||'<div class="archive-empty">没有匹配的档案 <button type="button" data-clear-library>清空筛选</button></div>';
  }
  document.querySelectorAll('[data-library-kind]').forEach(b=>b.onclick=()=>{
    if(libraryKind===b.dataset.libraryKind)return;
    searches.set(libraryKind,{filterValue,rarityValue,q:search.value});
    libraryKind=b.dataset.libraryKind;
    const saved=searches.get(libraryKind);
    filterValue=saved?.filterValue||'';rarityValue=saved?.rarityValue||'';search.value=saved?.q||'';
    renderFilters();renderLibrary();animate(document.getElementById('libraryGrid'));
  });
  document.getElementById('librarySearch').addEventListener('input',renderLibrary);
  document.getElementById('libraryFilter').onclick=e=>{const b=e.target.closest('[data-archive-filter]');if(b){filterValue=b.dataset.archiveFilter;if(filterValue==='投影')rarityValue='';renderFilters();renderLibrary();document.querySelector('[data-archive-filter][aria-pressed=true]')?.focus({preventScroll:true});}};
  document.getElementById('libraryRarity').onclick=e=>{const b=e.target.closest('[data-archive-rarity]');if(b){rarityValue=b.dataset.archiveRarity;renderFilters();renderLibrary();document.querySelector('[data-archive-rarity][aria-pressed=true]')?.focus({preventScroll:true});}};
  function clearFilters(){search.value='';resetFilters();renderLibrary();search.focus({preventScroll:true});}
  document.getElementById('libraryReset').onclick=clearFilters;
  function closeLibraryDialog(){document.getElementById('libraryDialog').hidden=true;dialogFocus?.focus({preventScroll:true});}
  document.getElementById('libraryGrid').addEventListener('click',e=>{
    if(e.target.closest('[data-clear-library]')){clearFilters();return;}
    const b=e.target.closest('[data-archive-id]');if(!b)return;const item=libraryItems().find(i=>String(i.id)===b.dataset.archiveId);if(!item)return;
    if(libraryKind!=='weapon')returnCard=String(item.id);
    if(libraryKind==='character'){window.ARCHIVE_CHARACTER_ID=String(item.id);window.matrixNavigate('character');return;}
    if(libraryKind==='boss'){window.matrixNavigate('boss',{focusId:item.id});return;}
    dialogFocus=b;
    window.renderWeaponArchive(item);
    document.getElementById('libraryDialog').hidden=false;
    document.getElementById('libraryDialogBody').scrollTop=0;
    document.getElementById('libraryDialogClose').focus({preventScroll:true});
  });
  document.getElementById('libraryDialogClose').onclick=closeLibraryDialog;
  document.getElementById('libraryDialog').onclick=e=>{if(e.target.id==='libraryDialog')closeLibraryDialog();};
  document.getElementById('libraryDialog').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeLibraryDialog();}if(e.key==='Tab'){const focusable=[...document.getElementById('libraryDialog').querySelectorAll('button,input,select,[tabindex="0"]')].filter(el=>!el.disabled&&el.getClientRects().length),first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}});
  function openRoute(){if(location.hash.startsWith('#character/')){const id=location.hash.slice(11);if(CH_INDEX[id]){window.ARCHIVE_CHARACTER_ID=id;window.matrixNavigate('character',{history:false});return;}}window.matrixNavigate(Object.keys(routes).find(k=>routes[k]===location.hash)||'planner',{history:false});}
  window.addEventListener('hashchange',openRoute);
  resetFilters();sync();
  if(location.hash.startsWith('#character/')){window.ARCHIVE_CHARACTER_ID=location.hash.slice(11);if(CH_INDEX[window.ARCHIVE_CHARACTER_ID])window.matrixNavigate('character',{history:false});}else{const initial=Object.keys(routes).find(k=>routes[k]===location.hash);if(initial&&initial!=='planner')window.matrixNavigate(initial,{history:false});}
})();
