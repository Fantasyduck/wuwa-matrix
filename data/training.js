/* SPDX-License-Identifier: GPL-3.0-only
 * 小维练度列表的统计与排序适配，来源见 third_party/XutheringWavesUID/NOTICE.md。
 * 这里只读取当前库街区账号。手动编排、导入的快照都不参与账号练度。
 */
const TRAINING_STANDARD = new Set(["1104","1203","1301","1405","1503"]);
function trainingIsUp(c){
  return Number(c.rank)===5 && !TRAINING_STANDARD.has(String(c.id)) && !c.gender && !c.name.startsWith("漂泊者");
}
function trainingRoster(){
  const account=roleAccountKey();
  const roles=account && ROLE_CACHE.account===account ? ROLE_CACHE.roles : {};
  const rows=KURO.user?kuroRoster().map(c=>{
    const detail=roles[c.id]||null;
    const score=detail?.echoes?.length?echoScoreRole(c,detail):null;
    return {c,detail,score};
  }):[];
  rows.sort((a,b)=>(b.score?.total??-1)-(a.score?.total??-1) ||
    b.c.rank-a.c.rank || (b.detail?.level??0)-(a.detail?.level??0) ||
    (b.detail?.chain??-1)-(a.detail?.chain??-1) || Number(b.c.id)-Number(a.c.id));
  const stat=(label,subset,match,known)=>({
    label,total:subset.length,count:subset.filter(match).length,unknown:subset.filter(row=>!known(row)).length
  });
  const stats=[
    {label:"UP 角色",count:rows.filter(r=>trainingIsUp(r.c)).length,total:CHARACTERS.filter(trainingIsUp).length},
    stat("高练角色",rows,r=>r.score?.total>=175 && r.score.grade.startsWith("S"),
      r=>r.detail && (r.detail.echoes.length ? r.score?.ready : r.detail.echoesAvailable)),
    ...[4,5].map(rank=>stat("高链"+(rank===4?"四":"五")+"星",rows.filter(r=>+r.c.rank===rank),
      r=>r.detail?.chain===6,r=>r.detail?.chain!=null))
  ];
  return {rows,stats,read:rows.filter(r=>r.detail).length};
}

window.trainingOverview=(()=>{
  const byId=id=>document.getElementById(id);
  const sync=byId("trainingSync"),panel=byId("trainingPanel"),toggle=byId("trainingToggle");
  const list=byId("trainingList"),query=byId("trainingQuery"),more=byId("trainingMore");
  const message=byId("trainingMessage"),stats=byId("trainingStats"),leaders=byId("trainingLeaders");
  const pageSize=8, skillNames=["普攻","技能","回路","解放","变奏"];
  let filter="all",expanded=false,session=-1,batch=null,notice="",lastFailed=[];
  let rows=[],remaining=[],autoSession=-1;
  let leaderHTML="",fromLeader=false;
  const canRead=()=>Boolean(KURO_CRED.token && KURO.user && !matrixLoginExpired());
  const waiting=r=>!r.detail?.skills;
  function weapons(detail){
    const w=detail.weapon||{},known=ROLE_WEAPONS[w.id];
    const name=known?.name||w.name;
    const src=known?"assets/weapon/"+known.id+".webp":rolePublicIcon(w.icon);
    return `<span class="tr-weapon">
      ${src?`<span class="tr-arm" data-rank="${known?.rank||w.rank||0}"><img src="${esc(src)}" alt="" loading="lazy" onerror="if(!resourceImageError(this))this.hidden=true"></span>`:""}
      <span><b>${esc(name||"武器未提供")}</b>${name?`<small>Lv.${detail.weaponLevel??"—"} <i>·</i> ${detail.refinement??"—"} 阶</small>`:""}</span>
    </span>`;
  }
  function weaponInfo(d){
    const info=WEAPON_DETAILS[d.weapon?.id];
    if(!info||info.skin)return "";
    // 图鉴只收录 1 级和满级，绝不向中间等级套用满级数据。
    const stats=info.stats?.[d.weaponLevel]||[];
    const effect=info.refinements?.find(e=>e.rank===d.refinement)?.effect;
    if(!stats.length&&!effect)return "";
    const value=row=>row.IsPercent?(row.Value/100).toFixed(1)+"%":row.IsRatio?(row.Value*100).toFixed(1)+"%":Math.trunc(row.Value);
    return `<details class="tr-weapon-data">
      <summary><span>武器属性</span>${stats.map(p=>`<span>${esc(p.Name)}${p.IsRatio?"加成":""} <b>${value(p)}</b></span>`).join("")}</summary>
      <p>${esc(info.name)} · Lv.${d.weaponLevel??"—"} / ${info.maxLevel}${d.weaponBreach!=null?`　突破 ${d.weaponBreach} 阶`:""}</p>
      ${effect?`<p><b>${esc(info.effectName)} · 精炼 ${d.refinement} 阶</b>　${esc(effect)}</p>`:""}
    </details>`;
  }
  function skills(c,detail,full=false){
    const icons=TRAINING_ICONS[c.id]||[];
    const data=CHARACTER_DETAILS[c.id]?.skills||[];
    return `<span class="tr-skills">${ROLE_SKILL_TYPES.map((type,i)=>{
      const label=data.find(s=>s.type===type)?.name;
      const level=detail.skills?.[i];
      const text=type+(label?" · "+label:"")+(level==null?" · 等级未提供":" · Lv."+level);
      return `<span class="tr-skill" title="${esc(text)}" aria-label="${esc(text)}">
        <span>${icons[i]?`<img loading="lazy" src="${esc(icons[i])}" alt="">`:type[0]}</span>
        ${full?`<small>${skillNames[i]}</small>`:""}<b class="${level>=10?"max":""}">${level??"—"}</b></span>`;
    }).join("")}</span>`;
  }
  function scoreBadge(row){
    const {score,detail}=row;
    if(!score?.ready){
      const label=!detail?(ROLE_ERRORS.has(row.c.id)?"读取失败":"待读取"):score?"词条不全":detail.echoesAvailable?"未装备声骸":"未返回声骸";
      return `<span class="tr-rating tr-unrated">${label}</span>`;
    }
    return `<span class="tr-rating" data-grade="${score.grade}">
      <strong>${score.grade}</strong><b>${score.total.toFixed(2)}</b>
    </span>`;
  }
  function leaderButton(row){
    const {c,detail,place,score}=row;
    const weapon=ROLE_WEAPONS[detail.weapon?.id]?.name||detail.weapon?.name||"武器未提供";
    const chain=detail.chain==null?"— 链":detail.chain+" 链";
    const label=characterLabel(c);
    const title=`第 ${place} 名 · ${label} · ${c.element} · ${weapon} · ${chain} · ${score.grade} ${score.total.toFixed(2)} 分`;
    const picture=window.RESONATOR_ART?.[c.id];
    const art=picture?.portrait?`<img alt="" class="portrait tr-official${picture.wide?' tr-wide':''}" data-member="${c.id}"
        style="--face-x:${picture.eye[0]}%;--face-y:${picture.eye[1]}%" src="${esc(picture.portrait)}">`:
      window.haloStudio?.stagePortrait?.(c)||`<img class="portrait" src="${esc(charIcon(c))}" alt="">`;
    return `<button type="button" class="tr-leader" data-tr-leader="${c.id}" aria-haspopup="dialog" title="${esc(title)}" aria-label="${esc(title)}">
      <span class="tr-leader-art">${art}</span>
      <span class="tr-leader-place">${place}</span>${elementIcon(c.element)}
      <span class="tr-leader-caption">
        <span class="tr-leader-name"><b>${esc(c.name)}</b><small><span>${esc(weapon)}</span>${chain}</small></span>
        ${scoreBadge(row)}
      </span>
    </button>`;
  }
  function renderLeaders(){
    const top=rows.filter(row=>row.place).slice(0,3);
    leaders.hidden=!top.length;
    const title=top.length===3?"声骸评分前三":"声骸评分";
    byId("trainingTitle").textContent=top.length?title:"练度总览";
    const html=top.length?`<div class="tr-podium">${top.map(leaderButton).join("")}</div>`:"";
    if(html===leaderHTML)return;
    const focused=document.activeElement?.dataset?.trLeader;
    leaders.setAttribute("aria-label",title);
    leaders.innerHTML=leaderHTML=html;
    if(focused)returnFocus(focused,true);
  }
  // 直达个人中心时，编排立绘的取景函数在导航脚本之后才初始化。
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",renderLeaders,{once:true});
  leaders.addEventListener("error",({target:img})=>{
    if(!img.matches("img.portrait"))return;
    if(img.dataset.member){
      const c=CH_INDEX[img.dataset.member];
      if(c&&window.haloStudio?.stagePortrait){img.outerHTML=window.haloStudio.stagePortrait(c);return;}
      if(c)img.dataset.fallback=charIcon(c);
      delete img.dataset.member;
      img.classList.remove("tr-official","tr-wide");
    }
    if(img.dataset.fallback){
      img.classList.remove("stage-art");
      img.removeAttribute("style");
      img.src=img.dataset.fallback;
      delete img.dataset.fallback;
    }else if(!resourceImageError(img))img.hidden=true;
  },true);
  function rowHTML(row){
    const {c,detail}=row,label=characterLabel(c);
    const lv=detail?.level,chain=detail?.chain;
    return `<button type="button" class="tr-row" data-tr-id="${c.id}" aria-haspopup="dialog" style="--tone:${EL_COLOR[c.element]||EL_COLOR.零}">
      <span class="tr-role"><span class="tr-place">${row.place||""}</span>${resonatorFace(c,label)}
        <span><b>${elementIcon(c.element)}${esc(label)}</b>
        <small>${detail?`${lv?"Lv."+lv:"等级 —"}<i>·</i>${chain==null?"— 链":chain+" 链"}`:esc(c.weapon)}</small></span>
      </span>
      ${scoreBadge(row)}
      ${detail?skills(c,detail)+weapons(detail):`<span class="tr-wait">${ROLE_PENDING.has(c.id)?"正在读取…":canRead()?(ROLE_ERRORS.has(c.id)?"重试读取":"读取此角色"):"查看详情"}</span>`}
      <span class="tr-next" aria-hidden="true"></span>
    </button>`;
  }
  function showRows(){
    const key=query.value.trim().toLowerCase();
    const matched=rows.filter(r=>(filter==="all" || String(r.c.rank)===filter || (filter==="missing" && waiting(r))) &&
      (!key || [r.c.name,characterLabel(r.c),r.c.en].some(x=>x?.toLowerCase().includes(key))));
    const shown=expanded?matched:matched.slice(0,pageSize);
    const oldFocus=document.activeElement?.dataset?.trId;
    list.innerHTML=shown.map(rowHTML).join("")||`<p class="tr-blank">${filter==="missing"&&!key?"没有待读取的角色":"没有匹配的共鸣者"}</p>`;
    if(oldFocus)list.querySelector('[data-tr-id="'+oldFocus+'"]')?.focus({preventScroll:true});
    more.hidden=matched.length<=pageSize;
    more.textContent=expanded?"收起列表":`查看其余 ${matched.length-pageSize} 位`;
    more.setAttribute("aria-expanded",String(expanded));
    byId("trainingFilter").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.trFilter===filter)));
  }
  function updateStatus(){
    const active=!!batch;
    const button=active?"暂停读取":!KURO.user?"连接库街区":!canRead()||!rows.length?"管理账号":
      remaining.length?"继续同步":lastFailed.length?"重试失败项":rows.some(waiting)?"同步练度":"刷新练度";
    sync.textContent=button;
    sync.disabled=!!batch?.stop;
    const text=active?`${batch.stop?"正在暂停":"同步中"} · ${batch.done} / ${batch.ids.length}${batch.name?"　"+batch.name:""}`:
      !KURO.user?"连接库街区后，查看已拥有角色的声骸评分、技能和武器。":
      !rows.length?"暂无可识别的共鸣者，请在账号管理中重新拉取角色。":
      !canRead()?"仅显示本机已缓存的配置，重新连接后可刷新。":
      notice||(rows.some(waiting)?`还有 ${rows.filter(waiting).length} 位待补全，已读数据可直接查看。`:"");
    message.hidden=!text;message.textContent=text;
    message.classList.toggle("is-error",!!lastFailed.length&&!active);
  }
  function render(){
    if(session!==ROLE_SESSION){
      session=ROLE_SESSION;filter="all";expanded=false;notice="";lastFailed=[];remaining=[];batch=null;
      query.value="";list.textContent="";
    }
    const model=trainingRoster();
    rows=model.rows;
    // 只在完整账号列表中计算名次，筛选、搜索和分页不重排名次。
    let place=0;
    for(const row of rows){
      if(row.score?.ready && Number.isFinite(row.score.total))row.place=String(++place).padStart(2,"0");
    }
    byId("trainingCount").textContent=rows.length?`已读取 ${model.read} / ${rows.length}`:"";
    byId("trainingContent").hidden=!rows.length;
    updateStatus();
    stats.hidden=!rows.length;
    stats.innerHTML=rows.length?model.stats.map(item=>{
      const pending=item.unknown>0;
      const hint=pending?`还有 ${item.unknown} 位待核对，当前仅统计已知角色`:item.label;
      const progress=item.total?item.count*100/item.total:0;
      return `<span title="${hint}"><b style="--tr-progress:${progress}%">${pending&&item.unknown===item.total?"—":item.count}<small> / ${item.total}</small></b>${item.label}${pending?`<sup aria-label="${hint}">*</sup>`:""}</span>`;
    }).join(""):"";
    renderLeaders();
    if(rows.length && !panel.hidden)showRows();
  }
  function expand(open){
    toggle.setAttribute("aria-expanded",String(open));panel.hidden=!open;
    if(open)render();
  }
  async function syncAfterLogin(){
    if(!canRead() || autoSession===ROLE_SESSION)return;
    roleEnsureAccount();
    // 从编排页登录时，个人中心还没有渲染本次账号。后台同步不改变面板折叠状态。
    render();
    if(batch || !rows.length)return;
    autoSession=ROLE_SESSION;
    return runBatch(rows.map(r=>r.c.id),true);
  }
  function manualSync(){
    if(batch){batch.stop=true;updateStatus();return;}
    if(!canRead()||!rows.length){setKuroOpen(true);return;}
    roleEnsureAccount();expand(true);
    const missing=rows.filter(waiting);
    const ids=remaining.length?remaining:lastFailed.length?lastFailed.slice():(missing.length?missing:rows).map(r=>r.c.id);
    return runBatch(ids);
  }
  async function runBatch(ids,afterLogin=false){
    const initial=new Map(rows.map(({c,detail})=>[c.id,detail]));
    const job=batch={ids,account:roleAccountKey(),session:ROLE_SESSION,done:0,stop:false,name:""};
    const current=()=>batch===job && job.session===ROLE_SESSION && job.account===roleAccountKey();
    const failed=remaining.length?lastFailed.slice():[];
    let consecutiveFailures=0,successes=0;
    notice="";lastFailed=[];remaining=[];
    if(!afterLogin)ROLE_ACCESS=null; // 登录刚重置授权，与战绩和编排共用本次请求。
    try{
      // 一次只请求一个角色，复用已有的授权、进行中的请求以及账号切换保护。
      for(const cid of ids){
        if(!current()||job.stop||!canRead())break;
        // 队伍或单人详情可能已更新该角色。只跳过本轮新取的配置，不跳过登录前的缓存。
        const cached=ROLE_CACHE.roles[cid];
        if(cached && cached!==initial.get(cid)){job.done++;successes++;consecutiveFailures=0;continue;}
        job.name=CH_INDEX[cid].name;updateStatus();
        try{
          if(afterLogin && ROLE_ERRORS.has(cid))throw ROLE_ERRORS.get(cid);
          await fetchRoleDetail(cid,true);
          successes++;consecutiveFailures=0;
        }catch{failed.push(cid);consecutiveFailures++;}
        if(!current())return;
        job.done++;
        if(consecutiveFailures>=3)break;
        if(job.done<ids.length && !job.stop)await new Promise(resolve=>setTimeout(resolve,180));
      }
    }finally{
      if(current()){
        batch=null;
        lastFailed=failed.filter(cid=>ROLE_ERRORS.has(cid));
        remaining=ids.slice(job.done);
        const stopped=remaining.length>0;
        notice=`${stopped?"已暂停":"同步完成"} · 已读取 ${successes} 位${lastFailed.length?`，${lastFailed.length} 位读取失败`:""}`;
        if(consecutiveFailures>=3 || (job.done && !successes))notice+="，请检查账号连接和角色详情权限。";
        window.renderPersonalDashboard();window.haloStudio?.sync?.();
        if(ROLE_DIALOG?.training)renderRoleDialog();
      }
    }
  }
  function returnFocus(cid,leader=fromLeader){
    const top=leader && leaders.querySelector('[data-tr-leader="'+cid+'"]');
    (top||list.querySelector('[data-tr-id="'+cid+'"]')||toggle).focus({preventScroll:true});
  }
  byId("roleDialogBody").addEventListener("error",({target:img})=>{
    if(!img.matches(".tr-scenery img"))return;
    const fallback=document.createElement("img");
    fallback.className="tr-art";
    fallback.alt="";
    fallback.onerror=()=>{fallback.hidden=true;};
    fallback.src=img.dataset.fallback;
    img.parentElement.replaceWith(fallback);
  },true);
  function showDetail(view){
    const c=CH_INDEX[view.cid];
    if(view.session!==ROLE_SESSION || !c || !KURO.user || !kuroOwnsCharacter(c)){closeRoleDialog();return;}
    const d=ROLE_CACHE.account===roleAccountKey()?ROLE_CACHE.roles[c.id]:null;
    const busy=ROLE_PENDING.has(c.id),err=ROLE_ERRORS.get(c.id);
    const art=CHARACTER_DETAILS[c.id]?.art||charIcon(c);
    const picture=window.RESONATOR_ART?.[c.id];
    const banner=picture?.vertical?`<div class="tr-scenery${picture.wide?' tr-wide':''}" style="--face-x:${picture.focus[0]*100}%;--face-y:${picture.focus[1]*100}%">
       <img src="${esc(picture.vertical)}" alt="" data-fallback="${esc(art)}">
      </div>`:`<img class="tr-art" src="${esc(art)}" alt="" onerror="this.hidden=true">`;
    const box=byId("roleDialogBody");
    const focused=box.contains(document.activeElement)?document.activeElement.id:"";
    byId("roleDlg").hidden=false;
    box.innerHTML=`<div class="tr-detail">
      <div class="tr-cover" style="--tone:${EL_COLOR[c.element]||EL_COLOR.零}">
        ${banner}
        <div class="tr-caption"><span class="role-eyebrow">RESONATOR / 练度档案</span>
          <h2 id="roleDialogTitle">${esc(characterLabel(c))}</h2>
          <div class="tr-meta">${elementIcon(c.element)} ${esc(c.element)}　Lv.${d?.level??"—"}　${d?.chain??"—"} 链</div>
          ${d?weapons(d):""}
        </div>
        <button type="button" class="role-close" id="roleClose" aria-label="关闭练度档案">✕</button>
      </div>
      <div class="tr-detail-body">
        <div class="tr-read"><span>${busy?"读取中…":d?(err||!canRead()?"本机缓存":"库街区 · 实装配置"):"尚未读取该角色"}</span>
          <button id="trainingRefresh" class="btn ghost" type="button" ${busy||!canRead()?"disabled":""}>${d?"刷新配置":"读取配置"}</button>
        </div>
        ${err?`<p class="role-read-error" role="status">${esc(err)}</p>`:""}
        ${d?`${skills(c,d,true)}${weaponInfo(d)}
          ${d.stats.length?`<h3 class="tr-detail-title">角色面板</h3>${roleStatsHTML(d.stats)}`:""}
          ${d.echoStats?.length?`<details class="tr-echo-stats"><summary>声骸属性合计</summary>${roleStatsHTML(d.echoStats)}</details>`:""}
          <div class="tr-echoes">${roleEchoesHTML(c,d,true)}</div>`:
          !canRead()?'<p class="role-local-note">请到个人中心重新连接库街区。</p>':""}
      </div></div>`;
    byId("roleClose").onclick=closeRoleDialog;
    byId("trainingRefresh").onclick=()=>loadOne(view);
    if(focused)(byId(focused)?.disabled?byId("roleClose"):byId(focused))?.focus({preventScroll:true});
  }
  async function loadOne(view){
    if(!batch&&!ROLE_PENDING.has(view.cid))ROLE_ACCESS=null;
    const task=fetchRoleDetail(view.cid,true);
    if(ROLE_DIALOG===view)showDetail(view);
    try{await task;}catch{ /* fetchRoleDetail 记录了脱敏错误。 */ }
    if(view.session!==ROLE_SESSION)return;
    lastFailed=lastFailed.filter(cid=>ROLE_ERRORS.has(cid));
    if(!ROLE_ERRORS.has(view.cid)){
      remaining=remaining.filter(cid=>cid!==view.cid);
    }
    if(!remaining.length)notice=lastFailed.length?`还有 ${lastFailed.length} 位读取失败`:"";
    window.renderPersonalDashboard?.();
    if(ROLE_DIALOG===view)showDetail(view);
  }
  sync.onclick=manualSync;
  toggle.onclick=()=>expand(panel.hidden);
  query.oninput=()=>{expanded=false;showRows();};
  byId("trainingFilter").onclick=e=>{
    const b=e.target.closest("[data-tr-filter]");if(!b)return;
    filter=b.dataset.trFilter;expanded=false;showRows();
  };
  more.onclick=()=>{
    expanded=!expanded;showRows();
    if(!expanded)toggle.scrollIntoView({block:"start"});
  };
  list.onclick=leaders.onclick=e=>{
    const target=e.target.closest("[data-tr-id],[data-tr-leader]");if(!target)return;
    const cid=target.dataset.trLeader||target.dataset.trId;
    const row=rows.find(r=>r.c.id===cid);if(!row)return;
    fromLeader=!!target.dataset.trLeader;
    roleEnsureAccount();
    const view=ROLE_DIALOG={training:true,cid:row.c.id,session:ROLE_SESSION};
    showDetail(view);byId("roleDialogBody").scrollTop=0;byId("roleClose")?.focus({preventScroll:true});
    if(ROLE_DIALOG===view && waiting(row)&&canRead())loadOne(view);
  };
  return {render,showDetail,returnFocus,syncAfterLogin};
})();
