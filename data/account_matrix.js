/* 库街区真实矩阵战绩。参考 XutheringWavesUID 的 api.py / requests.py / model/battle.py。
   只读官方接口；账号战绩独立于本地推演，临时授权和返回值不写入部署资源。 */
let ACCOUNT_MATRIX={account:"",data:null,busy:false,error:"",at:0,pending:null,phase:"",version:0};
function resetAccountMatrix(){
  const version=ACCOUNT_MATRIX.version+1;
  ACCOUNT_MATRIX={account:"",data:null,busy:false,error:"",at:0,pending:null,phase:"",version};
  if(typeof document!=="undefined")renderAccountMatrix();
}
function matrixNumber(value){if(value==null || value==="")return null;const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;}
function normalizeAccountMatrix(value){
  value=kuroDeep(value);
  if(!value || typeof value!=="object" || Array.isArray(value) || (!Array.isArray(value.modeDetails) && value.isUnlock!==false))throw new Error("库街区矩阵返回结构不完整");
  const mode=(value.modeDetails||[]).find(m=>Number(m.modeId)===1);
  const teams=(Array.isArray(mode?.teams)?mode.teams:[]).slice(0,80).map(team=>({
    score:matrixNumber(team.score),round:matrixNumber(team.round),bossCount:matrixNumber(team.bossCount),passBoss:matrixNumber(team.passBoss),
    roles:(Array.isArray(team.roleList)&&team.roleList.length?team.roleList:team.roleIcons?.map(iconUrl=>({iconUrl}))||[]).slice(0,3).map(r=>({id:String(r.roleId||""),icon:rolePublicIcon(r.iconUrl),branch:matrixNumber(r.skillBranchIndex)})),
    buffs:(Array.isArray(team.buffs)?team.buffs:[]).slice(0,8).map(b=>({id:String(b.buffId||""),name:roleText(b.buffName),description:roleText(b.desc),icon:rolePublicIcon(b.buffIcon)}))
  }));
  return {isUnlock:value.isUnlock!==false,endTime:matrixNumber(value.endTime),reward:matrixNumber(value.reward),totalReward:matrixNumber(value.totalReward),
    mode:mode?{hasRecord:mode.hasRecord===true,isUnlock:mode.isUnlock!==false,score:matrixNumber(mode.score),rank:matrixNumber(mode.rank),bossCount:matrixNumber(mode.bossCount),passBoss:matrixNumber(mode.passBoss),round:matrixNumber(mode.round),teams}:null};
}
// refreshData is an action: code=200 with null data can be a successful sync.
function matrixRefreshResponse(raw){
  const response=kuroResponse(raw),body=kuroDeep(raw?.json);
  if(!response.ok && Number(raw?.status)>=200 && Number(raw?.status)<300 && Number(body?.code)===200 && body?.success!==false)return {ok:true,data:body.data};
  return response;
}
async function readAccountMatrix(force=false){
  if(!KURO_CRED.token || !KURO.user)throw new Error("请先登录库街区");
  roleEnsureAccount();
  const account=roleAccountKey();
  if(ACCOUNT_MATRIX.account!==account)resetAccountMatrix();
  if(ACCOUNT_MATRIX.pending)return ACCOUNT_MATRIX.pending;
  if(!force && ACCOUNT_MATRIX.data)return ACCOUNT_MATRIX.data;
  ACCOUNT_MATRIX.account=account;ACCOUNT_MATRIX.busy=true;ACCOUNT_MATRIX.error="";ACCOUNT_MATRIX.phase="同步战绩中…";
  const version=ACCOUNT_MATRIX.version;
  const current=()=>version===ACCOUNT_MATRIX.version && account===roleAccountKey() && !!KURO_CRED.token;
  const task=(async()=>{
    try{
      const binding=await roleBinding();
      if(!current())throw new Error("账号已切换，已取消旧账号读取");
      let access=await roleAccess(binding);
      const body={gameId:3,roleId:String(binding.roleId),serverId:String(binding.serverId)};
      const headers=()=>({"b-at":access.accessToken,omitLoginToken:true,cache:"no-store"});
      const request=path=>kuroPostRaw(path,body,false,15000,headers()).then(kuroResponse);
      const sync=()=>kuroPostRaw("/aki/roleBox/akiBox/refreshData",body,false,15000,headers()).then(matrixRefreshResponse);
      let refreshed=await sync();
      if(!current())throw new Error("账号已切换，已取消旧账号读取");
      if(!refreshed.ok && Number(refreshed.code)===10900){
        ROLE_ACCESS=null;access=await roleAccess(binding);
        if(!current())throw new Error("账号已切换，已取消旧账号读取");
        refreshed=await sync();
        if(!current())throw new Error("账号已切换，已取消旧账号读取");
      }
      if(!refreshed.ok)throw new Error("同步战绩失败："+kuroSafeText(refreshed.msg||"库街区未完成数据同步")+(refreshed.code!=null?"（"+refreshed.code+"）":""));
      ACCOUNT_MATRIX.phase="读取矩阵中…";renderAccountMatrix();
      const paths=["/aki/roleBox/akiBox/newTowerIndex","/aki/roleBox/akiBox/newTowerDetail"];
      let responses=await Promise.all(paths.map(path=>request(path).catch(e=>({ok:false,msg:kuroSafeText(e.message)}))));
      if(responses.some(r=>Number(r.code)===10900) && current()){
        ROLE_ACCESS=null;access=await roleAccess(binding);
        if(!current())throw new Error("账号已切换，已取消旧账号读取");
        responses=await Promise.all(responses.map((r,i)=>r.ok?r:request(paths[i]).catch(e=>({ok:false,msg:kuroSafeText(e.message)}))));
      }
      if(!current())throw new Error("账号已切换，已取消旧账号读取");
      let data=null;const errors=[];
      for(const i of [1,0]){
        const response=responses[i];
        if(!response.ok){errors.push(kuroSafeText(response.msg||"矩阵读取失败")+(response.code!=null?"（"+response.code+"）":""));continue;}
        try{data=normalizeAccountMatrix(response.data);data.detailAvailable=i===1;break;}catch(e){errors.push(e.message);}
      }
      if(!data)throw new Error(errors.join("；")||"未能读取矩阵信息");
      ACCOUNT_MATRIX.data=data;ACCOUNT_MATRIX.at=Date.now();
      ACCOUNT_MATRIX.error=data.detailAvailable?"":("已读取实战概览，队伍详情暂不可用："+errors.join("；"));
      return data;
    }catch(e){if(current())ACCOUNT_MATRIX.error=kuroSafeText(e.message||"矩阵读取失败");throw e;}
    finally{if(current()){ACCOUNT_MATRIX.busy=false;ACCOUNT_MATRIX.pending=null;ACCOUNT_MATRIX.phase="";renderAccountMatrix();}}
  })();
  ACCOUNT_MATRIX.pending=task;renderAccountMatrix();return task;
}
// UI state is kept separately from official records and local team plans.
const MATRIX_RECORD_VIEW={account:"",selected:0};
function matrixTeamShortName(team,index){
  const initials=(team.roles||[]).slice(0,3).map(r=>CH_INDEX[r.id]?Array.from(String(CH_INDEX[r.id].name||'').trim())[0]||'?':'?').join('');
  return initials||'队伍 '+(index+1);
}
function matrixRankedTeams(teams){
  return teams.map((team,index)=>({team,index,score:matrixNumber(team.score),name:matrixTeamShortName(team,index)})).sort((a,b)=>a.score==null?(b.score==null?a.index-b.index:1):b.score==null?-1:b.score-a.score||a.index-b.index);
}
function matrixTeamLabel(team){return team.roles.map(r=>CH_INDEX[r.id]?characterLabel(CH_INDEX[r.id]):"未识别角色").join(" · ")||"角色资料未提供";}
function matrixParty(roles){
  return '<span class="matrix-party" aria-hidden="true">'+roles.slice(0,3).map(role=>{
    const c=CH_INDEX[role.id];
    return resonatorFace(c,c?characterLabel(c):'?');
  }).join('')+'</span>';
}
function matrixPlotHTML(ranked,selected,width,height){
  const series=ranked.map(entry=>entry.score);
  const compact=width<500,left=compact?35:49,right=compact?20:28,top=20,bottom=36,plotH=height-top-bottom;
  const highest=Math.max(1,...series.filter(n=>n!=null)),unit=10**Math.floor(Math.log10(highest)),step=Math.max(1,Math.ceil(highest/4/unit*10)/10*unit),ceiling=step*4;
  const x=i=>ranked.length===1?(width+left-right)/2:left+i*(width-left-right)/(ranked.length-1),y=n=>top+plotH*(1-n/ceiling);
  let paths=[],path=[];series.forEach((n,i)=>{if(n==null){if(path.length)paths.push(path);path=[];}else path.push([x(i),y(n)]);});if(path.length)paths.push(path);
  const axis=n=>n>=10000?(n/10000).toFixed(1).replace(/\.0$/,"")+"万":fmt(n);
  return `${[0,1,2,3,4].map(i=>{const n=i*step;return `<line x1="${left}" x2="${width-right}" y1="${y(n)}" y2="${y(n)}" class="matrix-gridline"/><text x="${left-(compact?5:9)}" y="${y(n)+4}" text-anchor="end" class="matrix-axis">${axis(n)}</text>`;}).join('')}
    ${paths.map(points=>`<path d="M${points.map(p=>p.join(',')).join(' L')} L${points.at(-1)[0]},${top+plotH} L${points[0][0]},${top+plotH} Z" fill="url(#matrixScoreFill)"/><path d="M${points.map(p=>p.join(',')).join(' L')}" class="matrix-score-line"/>`).join('')}
    ${ranked.map(({team:t,index,score,name},i)=>`<text x="${x(i)}" y="${height-15}" text-anchor="middle" class="matrix-axis matrix-team-axis ${index===selected?'selected':''}">${esc(name)}</text>${score==null?'':`<circle cx="${x(i)}" cy="${y(score)}" r="16" class="matrix-point-hit" data-matrix-point="${index}" data-matrix-rank="${i+1}" role="button" tabindex="0" aria-label="第 ${i+1} 名，${esc(name)}，${fmt(score)} 分，原第 ${index+1} 队，${esc(matrixTeamLabel(t))}" aria-pressed="${index===selected}"><title>${esc(name)} · ${fmt(score)} 分 · 原第 ${index+1} 队</title></circle><circle cx="${x(i)}" cy="${y(score)}" r="${index===selected?6:4}" class="matrix-score-dot ${index===selected?'selected':''}" pointer-events="none"/>`}`).join('')}`;
}
function matrixScoreChartHTML(teams){
  if(!teams.length)return '<p class="matrix-empty">官方接口暂未提供逐队记录，暂无可绘制的得分。</p>';
  const ranked=matrixRankedTeams(teams),known=ranked.map(entry=>entry.score).filter(n=>n!=null),max=known.length?Math.max(...known):null,average=known.length?known.reduce((a,b)=>a+b,0)/known.length:null;
  const width=Math.max(282,(teams.length-1)*33+55),height=206;
  const selected=teams[MATRIX_RECORD_VIEW.selected]?MATRIX_RECORD_VIEW.selected:ranked[0].index,selectedRank=ranked.findIndex(entry=>entry.index===selected);
  return `<section class="matrix-score-card" aria-labelledby="matrixScoreTitle">
    <div class="matrix-score-heading"><h3 id="matrixScoreTitle">实战得分排名</h3><span class="matrix-score-order">得分从高到低 ↓</span></div>
    <div class="matrix-chart-stats"><span>最高 <b>${max==null?'—':fmt(max)}</b></span><span>平均 <b>${average==null?'—':fmt(Math.round(average))}</b></span>${known.length<teams.length?`<span>${known.length} / ${teams.length} 队有得分</span>`:''}</div>
    <div class="matrix-chart-scroll" tabindex="0" aria-label="队伍得分图，可横向滚动"><svg class="matrix-score-chart" style="min-width:${width}px" viewBox="0 0 ${width} ${height}" aria-labelledby="matrixChartTitle matrixChartDesc"><title id="matrixChartTitle">队伍实战得分排名折线图</title><desc id="matrixChartDesc">横轴为队伍简称，按实战得分从高到低排列，纵轴为实战积分。点选数据点查看队伍；缺失分数不按零分计算。</desc><defs><linearGradient id="matrixScoreFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--plot-color)" stop-opacity=".27"/><stop offset="1" stop-color="var(--plot-color)" stop-opacity="0"/></linearGradient></defs>
    <g class="matrix-plot">${matrixPlotHTML(ranked,selected,width,height)}</g></svg></div>
    <div class="matrix-chart-selection" aria-live="polite">${matrixSelectionHTML(ranked[selectedRank],selectedRank)}</div></section>`;
}
function matrixSelectionHTML({team,index:selected,score:selectedScore},selectedRank){
  return `${matrixParty(team.roles)}<div><span>${selectedScore==null?'分数未提供':'第 '+(selectedRank+1)+' 名'} · 原第 ${selected+1} 队</span><b>${esc(matrixTeamShortName(team,selected))}<small class="matrix-selection-roles">${esc(matrixTeamLabel(team))}</small></b></div><strong>${selectedScore==null?'未提供':fmt(selectedScore)}<small> 实战积分</small></strong><button type="button" id="matrixChartTeam">查看队伍 ↗</button>`;
}
// 按实际像素重算坐标，调整窗口时不重建整个战绩列表。
let matrixPlotObserver;
function fitMatrixPlot(chart,teams){
  matrixPlotObserver?.disconnect();
  if(!chart||typeof ResizeObserver==='undefined')return;
  const svg=chart.querySelector('.matrix-score-chart');
  const ranked=matrixRankedTeams(teams);
  const order=chart.parentElement.querySelector('.matrix-score-order');
  matrixPlotObserver=new ResizeObserver(()=>{
    const width=svg.clientWidth,height=svg.clientHeight;
    if(!width||!height)return;
    order.textContent=chart.scrollWidth>chart.clientWidth?'左右滑动查看 ↔':'得分从高到低 ↓';
    const view=svg.viewBox.baseVal;
    if(view.width===width&&view.height===height)return;
    const focused=svg.contains(document.activeElement);
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    svg.querySelector('.matrix-plot').innerHTML=matrixPlotHTML(ranked,MATRIX_RECORD_VIEW.selected,width,height);
    if(focused)svg.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  });
  matrixPlotObserver.observe(svg);
  matrixPlotObserver.observe(chart);
}
function matrixLoginExpired(){
  return /登录失效|未登录|登录过期|重新登录|凭据失效|token.*(?:过期|失效|expired)/i.test(ACCOUNT_MATRIX.error);
}
function renderAccountMatrix(){
  if(typeof window.renderPersonalDashboard==="function")window.renderPersonalDashboard();
  const box=document.getElementById("accountMatrixBody");if(!box)return;
  const m=ACCOUNT_MATRIX,data=m.account===roleAccountKey()?m.data:null,mode=data?.mode;
  const value=n=>n==null?"—":fmt(n);
  const connected=Boolean(KURO.user&&KURO_CRED.token);
  const expired=connected&&matrixLoginExpired();
  const message=m.busy?'正在同步库街区战绩…':expired?'登录状态已过期，请重新连接库街区。':connected?'尚未同步本期战绩。':'连接库街区后可查看得分排名和逐队战绩。';
  const time=data?.endTime?new Date(data.endTime*(data.endTime>1e12?1:1000)).toLocaleDateString("zh-CN",{timeZone:"Asia/Hong_Kong"}):"";
  const teams=mode?.teams||[];
  const highest=Math.max(1,...teams.map(team=>team.score||0));
  const changed=MATRIX_RECORD_VIEW.account!==m.account;
  if(changed||!teams[MATRIX_RECORD_VIEW.selected]){
    MATRIX_RECORD_VIEW.account=m.account;
    MATRIX_RECORD_VIEW.selected=matrixRankedTeams(teams)[0]?.index??-1;
  }
  const sync=document.getElementById('matrixRead');
  sync.hidden=!connected&&!m.busy;
  sync.disabled=m.busy;
  sync.setAttribute('aria-busy',String(m.busy));
  sync.textContent=m.busy?(m.phase||"读取中…"):expired?"重新登录":m.error?"重试同步":"同步最新战绩";
  const updated=m.at&&data?new Date(m.at).toLocaleString("zh-CN",{timeZone:"Asia/Hong_Kong",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}):"";
  const meta=[updated&&'同步于 '+updated,time&&'结束日期 '+time,data?.reward!=null&&data?.totalReward!=null?'奖励 '+value(data.reward)+' / '+value(data.totalReward):''].filter(Boolean);
  const scroll=changed?0:box.querySelector('.matrix-chart-scroll')?.scrollLeft||0;
  const opened=changed?[]:[...box.querySelectorAll('.matrix-real-team[open]')].map(el=>el.dataset.matrixTeam);
  box.innerHTML=`
    <div class="matrix-import-actions">${data?.isUnlock&&mode?.isUnlock!==false&&mode?.hasRecord&&teams.length?`<button type="button" class="matrix-import-button" id="matrixImportTeams" ${m.busy?'disabled':''}>导入到编排 ↗</button>`:''}${typeof matrixImportBackup==='function'&&matrixImportBackup()?'<button type="button" class="matrix-import-restore" id="matrixRestoreTeams">恢复导入前编排</button>':''}</div><p id="matrixImportError" class="matrix-read-error" role="status" hidden></p>
    ${m.error?`<p class="matrix-read-error" role="status">${esc(expired?message:m.error)}</p>`:""}
    ${!data?(m.error?'':`<p class="matrix-empty" role="status">${message}</p>`):
      !data.isUnlock || mode?.isUnlock===false?'<p class="matrix-empty">当前账号尚未解锁矩阵。</p>':
      !mode?.hasRecord?'<p class="matrix-empty">本期还没有战绩，完成挑战后可同步。</p>':
      `<div class="matrix-real-stats"><div class="matrix-total-score"><small>实战总得分</small><b>${value(mode.score)}</b></div>${mode.rank>0?`<div><small>排名</small><b>${value(mode.rank)}</b></div>`:""}<div><small>到达轮次</small><b>${mode.round!=null?"R"+mode.round:"—"}</b></div><div><small>本轮击杀</small><b>${value(mode.passBoss)}${mode.bossCount!=null?`<em> / ${value(mode.bossCount)}</em>`:""}</b></div></div>
       <div class="matrix-real-meta">${meta.map(text=>`<span>${esc(text)}</span>`).join('')}</div>
       <div class="matrix-results">${matrixScoreChartHTML(teams)}${teams.length?`<section class="matrix-lineup" aria-label="实战上场队伍">
       <div class="matrix-teams-heading"><h3>上场顺序</h3><span>${teams.length} 队</span></div>
       <div class="matrix-real-teams">${teams.map((team,i)=>`<details class="matrix-real-team ${i===MATRIX_RECORD_VIEW.selected?'chart-selected':''}" data-matrix-team="${i}" ${opened.includes(String(i))?'open':''}><summary><span class="matrix-team-order">${String(i+1).padStart(2,'0')}</span>
          ${matrixParty(team.roles)}<span class="matrix-team-name"><strong>${esc(matrixTeamShortName(team,i))}</strong><small>${esc(matrixTeamLabel(team))}</small></span>
          <span class="matrix-team-meter" aria-hidden="true" style="--share:${100*(team.score||0)/highest}%"></span>
          <b>${value(team.score)}<small> 分</small></b><span class="matrix-team-chevron">⌄</span></summary><div class="matrix-team-content"><div class="matrix-real-roles">${team.roles.map(r=>{const c=CH_INDEX[r.id];return `<div style="--role-ring:${c?EL_COLOR[c.element]||EL_COLOR.零:EL_COLOR.零}">${avatarHTML(c?charIcon(c):r.icon,c?characterLabel(c):"角色未识别")}<span>${esc(c?characterLabel(c):"角色未识别")}</span></div>`;}).join("")}</div><div class="matrix-team-meta">${team.round!=null?"R"+team.round+" · ":""}击杀 ${value(team.passBoss)}${team.bossCount!=null?" / "+value(team.bossCount):""}</div><div class="matrix-real-buffs">${team.buffs.map(b=>`<span title="${esc(b.description)}">${b.icon?`<img src="${esc(b.icon)}" alt="" loading="lazy" onerror="this.hidden=true">`:""}${esc(b.name||"增幅回路")}</span>`).join("")}</div></div></details>`).join("")}</div></section>`:''}</div>`}`;
  const chart=box.querySelector('.matrix-chart-scroll'),list=box.querySelector('.matrix-real-teams');
  fitMatrixPlot(chart,teams);
  if(chart)chart.scrollLeft=scroll;
  sync.onclick=()=>{
    if(!connected||expired){setKuroOpen(true);return;}
    readAccountMatrix(true).catch(()=>{});
  };
  const importError=error=>{const message=box.querySelector('#matrixImportError');message.hidden=false;message.textContent=error.message||'操作未完成';};
  const importButton=box.querySelector('#matrixImportTeams');if(importButton)importButton.onclick=()=>{try{importMatrixTeams();}catch(e){importError(e);}};
  const restoreButton=box.querySelector('#matrixRestoreTeams');if(restoreButton)restoreButton.onclick=()=>{try{restoreMatrixTeamImport();}catch(e){importError(e);}};
  // 换选点时只更新曲线标记、当前队摘要和高亮，保留已展开队伍及练度页状态。
  const ranked=matrixRankedTeams(teams);
  const select=(index,focus=false)=>{
    const selected=box.querySelector(`[data-matrix-point="${index}"]`);
    if(!selected)return;
    MATRIX_RECORD_VIEW.selected=index;
    for(const point of chart.querySelectorAll('[data-matrix-point]')){
      const current=point===selected;
      point.setAttribute('aria-pressed',String(current));
      point.previousElementSibling.classList.toggle('selected',current);
      point.nextElementSibling.classList.toggle('selected',current);
      point.nextElementSibling.setAttribute('r',current?'6':'4');
    }
    for(const row of list.querySelectorAll('.matrix-real-team')){
      row.classList.toggle('chart-selected',Number(row.dataset.matrixTeam)===index);
    }
    const rank=Number(selected.dataset.matrixRank)-1;
    box.querySelector('.matrix-chart-selection').innerHTML=matrixSelectionHTML(ranked[rank],rank);
    if(focus&&selected){
      selected.focus({preventScroll:true});
      const viewport=selected.closest('.matrix-chart-scroll');
      const view=viewport.getBoundingClientRect(),pt=selected.getBoundingClientRect();
      viewport.scrollLeft+=Math.min(0,pt.left-view.left-8)||Math.max(0,pt.right-view.right+8);
    }
  };
  if(chart){
    chart.onclick=e=>{
      const point=e.target.closest('[data-matrix-point]');
      if(point)select(Number(point.dataset.matrixPoint));
    };
    chart.onkeydown=e=>{
      const point=e.target.closest('[data-matrix-point]');
      if(!point||!['Enter',' ','ArrowRight','ArrowLeft'].includes(e.key))return;
      e.preventDefault();
      const index=Number(point.dataset.matrixPoint);
      if(e.key==='Enter'||e.key===' '){select(index,true);return;}
      const known=ranked.filter(entry=>entry.score!=null);
      const position=known.findIndex(entry=>entry.index===index);
      const next=known[position+(e.key==='ArrowRight'?1:-1)];
      if(next)select(next.index,true);
    };
  }
  const selection=box.querySelector('.matrix-chart-selection');
  if(selection)selection.onclick=e=>{
    if(!e.target.closest('#matrixChartTeam'))return;
    const team=list.querySelector('.chart-selected');
    if(!team)return;
    team.open=true;
    team.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    team.querySelector('summary')?.focus({preventScroll:true});
  };
}
