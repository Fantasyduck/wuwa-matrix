/* 角色配置与库街区详情。只存规范化后的游戏数据，不保存原始响应或临时访问令牌。 */
const ROLE_DETAIL_KEY = "wuwa-role-details-v1";
const ROLE_WEAPONS = Object.fromEntries((typeof WEAPONS!=="undefined" ? WEAPONS : []).filter(w=>typeof WEAPON_DETAILS==="undefined" || !WEAPON_DETAILS[w.id]?.skin).map(w=>[w.id,w]));
let ROLE_CACHE = {account:"",roles:{}};
let ROLE_SESSION = 0;
const ROLE_PENDING = new Map(), ROLE_ERRORS = new Map();
let ROLE_ACCESS = null, ROLE_BINDING = null;
let ROLE_DIALOG = null;

function roleDps(damage){ return (Math.max(0,Number(damage)||0)/120/10000).toFixed(2); }
function roleInteger(value,min,max){
  if(value==null || value==="") return null;
  const n=Number(value); return Number.isFinite(n) ? Math.max(min,Math.min(max,Math.trunc(n))) : null;
}
function roleText(value){ return String(value==null?"":value).slice(0,240); }
function rolePublicIcon(value){
  try{ const u=new URL(String(value)); return u.protocol==="https:" && /(^|\.)(kurobbs\.com|nanoka\.cc)$/.test(u.hostname) ? u.href : ""; }
  catch(e){return "";}
}
function roleProps(list){
  if(!Array.isArray(list)) return [];
  return list.slice(0,40).filter(p=>p && typeof p==="object").map(p=>({
    name:roleText(p.attributeName ?? p.name ?? p.key),value:roleText(p.attributeValue ?? p.value)
  })).filter(p=>p.name && p.value!=="");
}
const ROLE_SKILL_TYPES=["常态攻击","共鸣技能","共鸣回路","共鸣解放","变奏技能"];
function roleSkillLevels(data){
  // 同一技能可能出现多次，沿用小维的最高等级与固定顺序。旧缓存缺技能时留空。
  if(!Array.isArray(data.skillList)){
    return Array.isArray(data.skills)?ROLE_SKILL_TYPES.map((_,i)=>roleInteger(data.skills[i],0,20)):null;
  }
  return ROLE_SKILL_TYPES.map(type=>{
    let best=null;
    for(const row of data.skillList){
      if((row?.skill?.type??row?.type)!==type)continue;
      const level=roleInteger(row.level,0,20);
      if(level!=null && (best==null || best<level))best=level;
    }
    return best;
  });
}
function normalizeRoleDetail(data,cid){
  if(typeof data==="string") {try{data=JSON.parse(data);}catch(e){data=null;}}
  if(!data || typeof data!=="object" || Array.isArray(data)) throw new Error("角色详情返回结构不完整");
  const role=data.role||{}, expected=String(cid);
  if(role.roleId!=null && String(role.roleId)!==expected) throw new Error("接口返回的角色与所选角色不一致");
  const wd=data.weaponData||{}, w=wd.weapon||data.weapon||{}, pd=data.phantomData||{};
  const chain=Array.isArray(data.chainList) ? data.chainList.filter(c=>c && (c.unlocked===true || c.unlocked===1)).length : roleInteger(data.chain ?? data.chainLevel ?? role.chainUnlockNum,0,6);
  let stats=data.roleAttributeList ?? data.attributeData ?? data.attributes ?? data.attributeList ?? data.props ?? [];
  if(stats && !Array.isArray(stats) && typeof stats==="object") stats=stats.attributeList||stats.attributes||stats.list||Object.entries(stats).map(([name,value])=>({name,value}));
  const equipped=pd.equipPhantomList ?? data.echoes;
  const echoesAvailable=Array.isArray(equipped) && data.echoesAvailable!==false;
  const echoes=(Array.isArray(equipped)?equipped:[]).filter(Boolean).slice(0,5).map(e=>{
    const p=e.phantomProp||e, f=e.fetterDetail||{};
    return {id:roleText(p.phantomId ?? e.id),name:roleText(p.name||e.name),icon:rolePublicIcon(p.iconUrl||e.icon),
      level:roleInteger(e.level,0,25),cost:roleInteger(e.cost ?? p.cost,0,4),set:roleText(f.name||e.set),
      main:roleProps(e.mainProps||e.main),sub:roleProps(e.subProps||e.sub),
      mainAvailable:e.mainAvailable??Array.isArray(e.mainProps||e.main),
      subAvailable:e.subAvailable??Array.isArray(e.subProps||e.sub)};
  });
  if(!data.role && !data.weaponData && !data.chainList && !data.stats && !data.echoes && !data.attributeData && !data.attributes)
    throw new Error("角色详情未包含配置数据");
  const branch=Array.isArray(data.skillBranchList) && data.skillBranchList.find(b=>b && data.activeBranchId && String(b.branchId)===String(data.activeBranchId));
  const modal=branch?.branchName||"";
  const echoModal=expected!=="1109"?"":modal.includes("霜渐")?"frost":modal.includes("声骸")?"phantom":
    ["phantom","frost"].includes(data.echoModal)?data.echoModal:"";
  return {id:expected,level:roleInteger(data.level ?? role.level,1,90),chain:roleInteger(chain,0,6),
    weapon:{id:roleText(w.weaponId ?? w.id),name:roleText(w.weaponName||w.name),type:roleText(w.weaponTypeName||w.type),
      rank:roleInteger(w.weaponStarLevel ?? w.rank,1,5),icon:rolePublicIcon(w.weaponIcon||w.icon)},
    refinement:roleInteger(wd.resonLevel ?? data.refinement,1,5),weaponLevel:roleInteger(wd.level ?? data.weaponLevel,1,90),
    skills:roleSkillLevels(data),weaponBreach:roleInteger(wd.breach??data.weaponBreach,0,6),echoModal,
    echoStats:roleProps(data.equipPhantomAddPropList||data.echoStats),
    stats:roleProps(data.stats||stats),echoes,echoesAvailable,at:Date.now()};
}
function roleAccountKey(){
  return typeof KURO!=="undefined" && KURO.user ? String(KURO.user.roleId||"")+":"+String(KURO.user.serverId||"") : "";
}
function roleLoadCache(){
  try{
    const saved=JSON.parse(localStorage.getItem(ROLE_DETAIL_KEY)||"null");
    if(saved && saved.account===roleAccountKey() && saved.roles && typeof saved.roles==="object") {
      const roles={};
      Object.entries(saved.roles).forEach(([id,value])=>{try{roles[id]=roleSnapshot(value,id);}catch(e){}});
      ROLE_CACHE={account:saved.account,roles};
    }
  }catch(e){}
}
function roleSnapshot(value,id){
  if(!value || typeof value!=="object") return null;
  const detail=normalizeRoleDetail({role:{roleId:id},level:value.level,chain:value.chain,
    skills:value.skills,weaponBreach:value.weaponBreach,echoStats:value.echoStats,echoModal:value.echoModal,
    weapon:value.weapon,refinement:value.refinement,weaponLevel:value.weaponLevel,stats:value.stats||[],echoes:value.echoes||[],
    echoesAvailable:value.echoesAvailable??Boolean(value.echoes?.length)},id);
  detail.at=Number.isSafeInteger(value.at)?value.at:0;
  return detail;
}
function roleResetAccount(keepOwned=false){
  const account=roleAccountKey(),roles={};
  if(keepOwned && KURO.user?.roleId && KURO.user.serverId && account===ROLE_CACHE.account){
    for(const c of kuroRoster()){
      if(ROLE_CACHE.roles[c.id])roles[c.id]=ROLE_CACHE.roles[c.id];
    }
  }
  ROLE_SESSION++; ROLE_CACHE={account,roles};
  ROLE_PENDING.clear();ROLE_ERRORS.clear();ROLE_ACCESS=null;ROLE_BINDING=null;ROLE_SYNC_PROMISE=null;
  try{
    if(Object.keys(roles).length)localStorage.setItem(ROLE_DETAIL_KEY,JSON.stringify(ROLE_CACHE));
    else localStorage.removeItem(ROLE_DETAIL_KEY);
  }catch(e){}
  if(ROLE_DIALOG?.training)closeRoleDialog();
  if(typeof resetAccountMatrix==="function")resetAccountMatrix();
  if(ROLE_DIALOG) renderRoleDialog();
}
function roleEnsureAccount(){if(ROLE_CACHE.account!==roleAccountKey()) roleResetAccount();}
function roleDetailOf(team,cid){
  const current=ROLE_CACHE.account===roleAccountKey() ? ROLE_CACHE.roles[cid] : null;
  if(current) return current;
  const cfg=(team.roleConfigs||{})[cid];
  return cfg && cfg.snapshot ? roleSnapshot(cfg.snapshot,cid) : null;
}
function roleConfigOf(team,cid){
  const cfg=(team.roleConfigs||{})[cid]||{}, detail=roleDetailOf(team,cid)||{};
  const own=(key)=>Object.prototype.hasOwnProperty.call(cfg,key);
  const id=own("weaponId") ? cfg.weaponId : (detail.weapon||{}).id||"";
  const known=ROLE_WEAPONS[id];
  const weapon=known ? {...known,icon:typeof WEAPON_PORTRAITS!=="undefined" ? WEAPON_PORTRAITS[id]||"" : ""}
    : ((detail.weapon||{}).id===id ? detail.weapon : {id,name:"未选择武器",icon:""});
  return {chain:own("chain") ? roleInteger(cfg.chain,0,6) : detail.chain??null,weapon,
    refinement:own("refinement") ? roleInteger(cfg.refinement,1,5) : detail.refinement??(id?1:null),
    weaponLevel:own("weaponLevel") ? roleInteger(cfg.weaponLevel,1,90) : detail.weaponLevel??null,
    detail:{...detail,echoModal:cfg.echoModal||detail.echoModal||""},source:ROLE_CACHE.account===roleAccountKey() && ROLE_CACHE.roles[cid] ? "account" : detail.id?"snapshot":"empty",manual:Object.keys(cfg).some(k=>["chain","weaponId","refinement","weaponLevel"].includes(k))};
}
function cleanRoleConfigs(raw){
  const out={};
  if(!raw || typeof raw!=="object" || Array.isArray(raw)) return out;
  Object.entries(raw).slice(0,64).forEach(([id,c])=>{
    if(!/^\d{4}$/.test(id) || !c || typeof c!=="object") return;
    const cfg={};
    ["chain","refinement","weaponLevel"].forEach(k=>{if(Object.prototype.hasOwnProperty.call(c,k)) cfg[k]=roleInteger(c[k],k==="chain"?0:1,k==="chain"?6:k==="refinement"?5:90);});
    if(Object.prototype.hasOwnProperty.call(c,"weaponId")) cfg.weaponId=/^\d{1,12}$/.test(String(c.weaponId)) ? String(c.weaponId) : "";
    if(["frost","phantom"].includes(c.echoModal) && id==="1109") cfg.echoModal=c.echoModal;
    if(c.snapshot){try{cfg.snapshot=roleSnapshot(c.snapshot,id);}catch(e){}}
    out[id]=cfg;
  });
  return out;
}
function serializeRoleConfigs(team){
  const out=cleanRoleConfigs(team.roleConfigs);
  team.members.filter(Boolean).forEach(c=>{
    const detail=roleDetailOf(team,c.id);
    if(detail) out[c.id]={...(out[c.id]||{}),snapshot:roleSnapshot(detail,c.id)};
  });
  return out;
}
async function roleBinding(){
  if(KURO.user && KURO.user.roleId && KURO.user.serverId) return {roleId:KURO.user.roleId,serverId:KURO.user.serverId,userId:KURO.user.userId};
  if(!ROLE_BINDING) ROLE_BINDING=(async()=>{
    const u=kuroResponse(await kuroPostRaw("/gamer/role/list",{gameId:3},false,12000));
    if(!u.ok) throw new Error(kuroSafeText(u.msg||"绑定账号读取失败"));
    const list=Array.isArray(u.data)?u.data:(u.data||{}).roleList||[];
    const r=list.find(r=>Number(r.gameId)===3 && String(r.roleId)===String((KURO.user||{}).roleId));
    if(!r) throw new Error("请重新登录库街区并选择绑定角色");
    return r;
  })();
  try{return await ROLE_BINDING;}catch(e){ROLE_BINDING=null;throw e;}
}
async function roleAccess(binding){
  if(!ROLE_ACCESS) ROLE_ACCESS=(async()=>{
    const body={roleId:String(binding.roleId),serverId:String(binding.serverId)};
    if(binding.userId!=null && binding.userId!=="") body.userId=String(binding.userId);
    const u=kuroResponse(await kuroPostRaw("/aki/roleBox/requestToken",body,false,12000));
    if(!u.ok) throw new Error(kuroSafeText(u.msg||"角色详情授权失败"));
    let data=u.data;if(typeof data==="string"){try{data=JSON.parse(data);}catch(e){}}
    if(!data || typeof data.accessToken!=="string" || !data.accessToken.trim()) throw new Error("角色详情授权未返回临时访问令牌，请重新登录后重试");
    // 官方 mcbox：b-at 始终发送；tokenRequire=false 时省略登录 token。
    // tokenRequire 控制登录 token，不能用来判断是否需要 b-at。
    return {accessToken:data.accessToken,tokenRequire:data.tokenRequire!==false};
  })();
  try{return await ROLE_ACCESS;}catch(e){ROLE_ACCESS=null;throw e;}
}
async function fetchRoleDetail(cid,force){
  roleEnsureAccount();
  if(!KURO_CRED.token || !KURO.user) throw new Error("登录库街区后可读取账号声骸和面板");
  if(!kuroOwnsCharacter(CH_INDEX[cid]||{})) throw new Error("该角色不在当前账号的已拥有角色中");
  if(!force && ROLE_CACHE.roles[cid]) return ROLE_CACHE.roles[cid];
  if(ROLE_PENDING.has(cid)) return ROLE_PENDING.get(cid);
  const session=ROLE_SESSION;
  const task=(async()=>{
    const binding=await roleBinding();
    if(session!==ROLE_SESSION) throw new Error("账号已切换，已取消旧账号读取");
    const access=await roleAccess(binding);
    if(session!==ROLE_SESSION) throw new Error("账号已切换，已取消旧账号读取");
    const body={gameId:3,roleId:String(binding.roleId),serverId:String(binding.serverId),id:String(cid),channelId:"19",countryCode:"1"};
    const headers={"b-at":access.accessToken};
    if(!access.tokenRequire) headers.omitLoginToken=true;
    const u=kuroResponse(await kuroPostRaw("/aki/roleBox/akiBox/getRoleDetail",body,false,15000,headers));
    if(!u.ok) {
      const code=u.code!=null?"（"+u.code+"）":"";
      throw new Error(kuroSafeText(u.msg||"角色详情读取失败")+code+(Number(u.code)===10900?"。请在库街区切换当前绑定角色、确认角色详情可见后重试。":""));
    }
    const detail=normalizeRoleDetail(u.data,cid);
    if(session!==ROLE_SESSION) throw new Error("账号已切换，已取消旧账号读取");
    ROLE_CACHE.roles[cid]=detail;ROLE_ERRORS.delete(cid);
    try{localStorage.setItem(ROLE_DETAIL_KEY,JSON.stringify(ROLE_CACHE));}catch(e){}
    return detail;
  })();
  ROLE_PENDING.set(cid,task);
  try{return await task;}catch(e){if(session===ROLE_SESSION) ROLE_ERRORS.set(cid,kuroSafeText(e.message||e));throw e;}
  finally{if(ROLE_PENDING.get(cid)===task) ROLE_PENDING.delete(cid);}
}
function roleRefreshViews(){
  renderSummary();window.renderPersonalDashboard?.();
  if(ROLE_DIALOG) renderRoleDialog(true);
}
let ROLE_SYNC_PROMISE=null;
function roleSyncTeams(force){
  if(ROLE_SYNC_PROMISE) return ROLE_SYNC_PROMISE;
  const task=roleSyncTeamsWork(force);
  ROLE_SYNC_PROMISE=task;
  task.finally(()=>{if(ROLE_SYNC_PROMISE===task) ROLE_SYNC_PROMISE=null;}).catch(()=>{});
  return task;
}
async function roleSyncTeamsWork(force){
  if(!KURO_CRED.token || !KURO.user) return;
  roleEnsureAccount();
  const ids=[...new Set(state.teams.flatMap(t=>t.members.filter(Boolean).map(c=>c.id)))].filter(id=>
    kuroOwnedSet().has((CH_INDEX[id]||{}).name) && (force || (!ROLE_CACHE.roles[id] && !ROLE_ERRORS.has(id))));
  let cursor=0;
  await Promise.all([0,1].map(async()=>{while(cursor<ids.length){const id=ids[cursor++];try{await fetchRoleDetail(id,force);}catch(e){} }}));
  if(ids.length) roleRefreshViews();
}
function roleSlotBadge(team,c){
  const cfg=roleConfigOf(team,c.id);
  return cfg.chain==null ? "" : `<span class="role-chain" title="共鸣链 ${cfg.chain}">${cfg.chain}</span>`;
}
function roleSettingsButton(c){
  return `<button type="button" class="role-settings" aria-label="配置${esc(characterLabel(c))}的武器与共鸣链" title="角色配置">
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true">
      <path d="m9.7 2-.6 2.4-1.8 1L5 4.7 2.7 8.6l1.8 1.7v3.4l-1.8 1.7L5 19.3l2.3-.7 1.8 1 .6 2.4h4.6l.6-2.4 1.8-1 2.3.7 2.3-3.9-1.8-1.7v-3.4l1.8-1.7L19 4.7l-2.3.7-1.8-1L14.3 2Z"/>
      <circle cx="12" cy="12" r="3.25"/>
    </svg></button>`;
}
// 未装备时借用同类教学武器的轮廓，只作图标，不写入方案。
function weaponSymbol(c){
  const id=({"长刃":"21010011","迅刀":"21020011","佩枪":"21030011","臂铠":"21040011","音感仪":"21050011"})[c.weapon];
  return id && typeof WEAPON_PORTRAITS!=="undefined" ? WEAPON_PORTRAITS[id] : null;
}
function weaponPlaceholder(c){
  const fallback=({"长刃":"broadblade","迅刀":"sword","佩枪":"pistols","臂铠":"gauntlets","音感仪":"rectifier"})[c.weapon]||"arsenal";
  return `<img class="weapon-placeholder" src="${weaponSymbol(c)||'assets/ui/equipment/'+fallback+'.svg'}" alt="" draggable="false">`;
}
function roleWeaponStrip(team,c){
  const cfg=roleConfigOf(team,c.id),w=cfg.weapon;
  return `<div class="weapon-mini${w.icon?"":" unequipped"}" title="${esc(w.name||"未选择武器")}"><span class="weapon-mini-art">${w.icon?`<img src="${esc(w.icon)}" alt="" loading="lazy">`:weaponPlaceholder(c)}${w.id && cfg.refinement!=null?`<b>${cfg.refinement}</b>`:""}</span><span>${esc(w.name||"未选择武器")}</span></div>`;
}
function roleSetConfig(key,value){
  if(!ROLE_DIALOG) return;
  const team=findTeam(ROLE_DIALOG.teamId);if(!team) return;
  team.roleConfigs=team.roleConfigs||{};
  const cfg=team.roleConfigs[ROLE_DIALOG.cid]||(team.roleConfigs[ROLE_DIALOG.cid]={});
  if(key==="echoModal"){
    if(ROLE_DIALOG.cid!=="1109" || !["frost","phantom"].includes(value)) return;
    cfg.echoModal=value;
  }else if(key==="weaponId") {
    const c=CH_INDEX[ROLE_DIALOG.cid],w=ROLE_WEAPONS[value];
    if(value && (!w || w.type!==c.weapon)) return;
    cfg.weaponId=String(value);cfg.refinement=value?1:null;
  }else cfg[key]=roleInteger(value,key==="chain"?0:1,key==="chain"?6:key==="refinement"?5:90);
  save();renderTeams();
  // 改变装备或声骸评分模态会切换整组控件和评分内容。
  if(key==="weaponId" || key==="echoModal"){
    renderRoleDialog();
    if(key==="echoModal") document.querySelector('#roleDialogBody [data-role-field="echoModal"]')?.focus({preventScroll:true});
    return;
  }
  // 数值修改不重建档案。保留滑块、刻度焦点和滚动位置，避免重播入场动画。
  const root=document.getElementById('roleDialogBody');
  const field=root.querySelector('[data-role-field="'+key+'"]');
  if(!field){renderRoleDialog();return;}
  if(field.type==="range"){
    const resetFocused=root.querySelector('.rd-clear:focus');
    paintRoleLevel(field,cfg[key]);
    if(resetFocused && cfg[key]==null) field.focus({preventScroll:true});
  }else field.value=cfg[key]??"";
  root.querySelector('.role-source').textContent="含手动配置";
  root.querySelector('#roleRestore').disabled=false;
}
function roleStatsHTML(props){
  return props.length ? `<div class="role-stats">${props.map(p=>`<div><span>${esc(p.name)}</span><b>${esc(p.value)}</b></div>`).join("")}</div>`
    : `<div class="role-empty">库街区暂未提供该角色的面板属性。共鸣链和武器配置可在「配置」中手动选择。</div>`;
}
function roleEffect(key,n,weaponId){
  if(!n) return null;
  if(key==="chain"){
    const row=typeof CHARACTER_DETAILS!=="undefined" && CHARACTER_DETAILS[ROLE_DIALOG.cid]?.chains?.find(item=>item.level==n);
    if(!row) return null;
    const text=String(row.desc||"").replace(/\{(\d+)\}/g,(_,i)=>row.param?.[i]??"").replace(/<[^>]*>/g,"");
    return {name:row.name,text};
  }
  const weapon=typeof WEAPON_DETAILS!=="undefined" && WEAPON_DETAILS[weaponId];
  const text=weapon?.refinements?.find(item=>item.rank==n)?.effect;
  return text?{name:weapon.effectName||"精炼效果",text}:null;
}
// 每个阶位都有独立的声纹。中心主峰和两侧的泛音共用同一条水平轴。
function roleTuningMark(rank){
  const peaks=[20,11,6,3,6,4,2,1.5,1];
  const signal=Array.from({length:17},(_,i)=>{
    const distance=Math.abs(i-8);
    const h=peaks[distance]*(.69+rank*.062),x=48+(i-8)*5;
    const w=distance===0?2.2:distance<3?1.35:1;
    return `<path style="--delay:${distance*21}ms" d="M${x} ${22-h}l${w} ${h} -${w} ${h} -${w} -${h}Z"/>`;
  }).join("");
  return `<svg class="rd-signal" viewBox="0 0 96 44" preserveAspectRatio="none" aria-hidden="true">
    <path class="rd-overtone" d="M0 22C20 22 29 11 48 11S76 22 96 22C76 22 67 33 48 33S20 22 0 22Z"/>
    <g>${signal}</g>
  </svg><span class="rd-rank">${rank}</span>`;
}
function roleLevelControl(key,title,min,max,weaponId){
  const chain=key==="chain",disabled=!chain&&!weaponId,unit=chain?"链":"阶";
  const nodes=Array.from({length:max-min+1},(_,i)=>{
    const n=i+min,src=chain&&window.CHAIN_ICONS?.[ROLE_DIALOG.cid]?.[n-1];
    const name=roleEffect(key,n,weaponId)?.name;
    const symbol=src?`<img src="${esc(src)}" alt="" draggable="false">`:
      '<svg viewBox="0 0 32 32" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 16h2m3-3v6m4-11v16m4-19v22m4-16v10m4-8v6m3-3h2"/></svg>';
    const mark=chain?`<span class="rd-sigil">${symbol}</span><span class="rd-ordinal">${n}</span>`
      :roleTuningMark(n);
    return `<button type="button" data-role-level="${key}" data-level="${n}" aria-label="${title} ${n} ${unit}" title="${esc(name||title)} · ${n} ${unit}" ${disabled?"disabled":""}>${mark}</button>`;
  });
  return `<section class="role-level-control rd-${key} ${disabled?"unavailable":""}" aria-label="${title}" data-weapon="${esc(weaponId||"")}">
    <div class="rd-label"><strong>${title}</strong>
      ${chain?' <button type="button" class="rd-clear" data-role-level="chain" data-level="" aria-label="清除共鸣链" title="将共鸣链设为未设置">清除</button>':""}
      <button class="rd-info" type="button" hidden><span></span></button>
      <output for="role-${key}"></output>
    </div>
    <input id="role-${key}" data-role-field="${key}" type="range" min="${min}" max="${max}" step="1" aria-label="${title}" ${disabled?"disabled":""}>
    <div class="rd-track">${nodes.join("")}</div>
  </section>`;
}
function roleWeaponPickerHTML(c,cfg,weapons){
  const w=cfg.weapon;
  const image=(weapon)=>{
    const icon=typeof WEAPON_PORTRAITS!=="undefined"?WEAPON_PORTRAITS[weapon.id]||weapon.icon:weapon.icon;
    return icon?`<img src="${esc(icon)}" alt="" draggable="false">`:weaponPlaceholder(c);
  };
  if(!ROLE_DIALOG.weaponPicker) return `<div class="rd-equipment">
    <button type="button" class="rd-pick" id="roleWeaponPicker" aria-label="${w.id?"更换武器":"选择武器"} · ${esc(w.name||c.weapon)}">
      <span class="rd-weapon-art">${image(w)}</span>
      <span class="rd-weapon-name">
        <span class="rd-weapon-title"><b>${esc(w.id?w.name:"未选择武器")}</b>
          <span class="rd-link"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h17l-4-4M21 16H4l4 4"/></svg>${w.id?"更换":"选择"}</span>
        </span>
        <small>${w.id&&w.rank?`<span>${"★".repeat(w.rank)}</span>`:""}${esc(c.weapon)}${w.id?"":" · 武器图鉴"}</small>
      </span>
    </button>
    <label>武器等级<span class="rd-level">
      <input data-role-field="weaponLevel" aria-label="武器等级" type="number" inputmode="numeric" min="1" max="90" value="${w.id?cfg.weaponLevel??"":""}" placeholder="—" ${!w.id?"disabled":""}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></svg>
    </span></label>
  </div>`;
  return `<div class="rd-catalog" id="roleWeaponCatalog">
      <div class="role-weapon-tools"><button type="button" id="roleWeaponPicker" class="rd-back">返回配置</button>
        <input id="roleWeaponSearch" type="search" placeholder="搜索${esc(c.weapon)}…" aria-label="搜索武器名称" value="${esc(ROLE_DIALOG.weaponQuery||"")}">
        <button type="button" id="roleWeaponClear" ${!w.id?"disabled":""}>卸下武器</button></div>
      <div class="role-weapon-ranks" aria-label="武器星级筛选">${[0,5,4,3,2,1].map(rank=>`<button type="button" data-weapon-rank="${rank}" aria-pressed="${(ROLE_DIALOG.weaponRank||0)===rank}">${rank?rank+" 星":"全部"}</button>`).join("")}</div>
      <div class="role-weapon-grid">${[...weapons].sort((a,b)=>b.rank-a.rank||a.name.localeCompare(b.name,"zh-CN")).map(weapon=>`<button type="button" class="role-weapon-card" data-weapon-id="${weapon.id}" data-weapon-name="${esc(weapon.name)}" data-rank="${weapon.rank}" aria-pressed="${w.id===weapon.id}" title="${esc(weapon.name)} · ${weapon.rank} 星"><span class="role-weapon-card-art">${image(weapon)}</span><b>${esc(weapon.name)}</b><small>${"★".repeat(weapon.rank)}</small><span class="role-weapon-selected" aria-hidden="true">✓</span></button>`).join("")}</div>
      <p class="role-weapon-no-results" id="roleWeaponEmpty" hidden>未找到符合条件的武器</p></div>`;
}
function roleConfigHTML(c,cfg,weapons){
  const weapon=roleWeaponPickerHTML(c,cfg,weapons);
  if(ROLE_DIALOG.weaponPicker) return weapon;
  return `<div class="rd-settings">${roleLevelControl("chain","共鸣链",0,6)}${weapon}${roleLevelControl("refinement","武器精炼",1,5,cfg.weapon.id)}</div>`;
}
function paintRoleLevel(input,value){
  const key=input.dataset.roleField,chain=key==="chain",unit=chain?"链":"阶";
  const control=input.closest('.role-level-control'),unset=value==null||input.disabled;
  const current=value??Number(input.min);
  if(input.valueAsNumber!==current) input.value=current;
  const label=input.disabled?"未选择武器":unset?"未设置":value+unit;
  input.setAttribute('aria-valuetext',label);
  control.classList.toggle('unset',unset);
  if(!chain)control.style.setProperty('--rank',current-1);
  control.style.setProperty('--progress',((current-input.min)/(input.max-input.min)*100)+'%');
  control.querySelector('output').innerHTML=unset?label:value+' <small>'+unit+'</small>';
  control.querySelectorAll('.rd-track button').forEach(b=>{
    b.setAttribute('aria-pressed',!unset && Number(b.dataset.level)===value);
    b.classList.toggle('lit',!unset && Number(b.dataset.level)<=value);
  });
  if(chain) control.querySelector('.rd-clear').disabled=unset;
  const info=control.querySelector('.rd-info'),effect=unset?null:roleEffect(key,value,control.dataset.weapon);
  info.hidden=!effect;
  if(effect){
    info.querySelector('span').textContent=effect.name;
    info.title=effect.name+" · 查看"+label+"效果";
    info.setAttribute("aria-label",info.title);
  }
}
// 点击和键盘输入直接提交。横向拖动时只更新界面，放手才写入方案。
function bindRoleLevel(input,value){
  const control=input.closest('.role-level-control'),track=control.querySelector('.rd-track');
  const key=input.dataset.roleField;
  paintRoleLevel(input,value);
  if(input.disabled)return;
  input.oninput=()=>paintRoleLevel(input,input.valueAsNumber);
  const info=control.querySelector('.rd-info');
  info.onclick=()=>{
    const effect=roleEffect(key,input.valueAsNumber,control.dataset.weapon);
    if(!effect)return;
    const settings=control.parentElement,details=document.createElement("section");
    details.className="rd-description rd-"+key;
    details.innerHTML=`<button type="button" class="rd-back">返回配置</button><h3>${esc(effect.name)}<small>${input.getAttribute("aria-valuetext")}</small></h3><p>${esc(effect.text)}</p>`;
    const back=details.querySelector("button");
    back.onclick=()=>{
      details.remove();settings.hidden=false;
      if(ROLE_DIALOG.refreshPending)renderRoleDialog();
      const target=document.querySelector('.rd-'+key+' .rd-info');
      (target?.hidden?document.getElementById('role-'+key):target)?.focus();
    };
    settings.hidden=true;settings.after(details);details.parentElement.scrollTop=0;back.focus({preventScroll:true});
  };
  track.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    const n=Number(e.target.dataset.level);
    const steps={ArrowLeft:n-1,ArrowRight:n+1,ArrowUp:n+1,ArrowDown:n-1,Home:input.min,End:input.max};
    if(!Object.prototype.hasOwnProperty.call(steps,e.key))return;
    e.preventDefault();
    const next=roleInteger(steps[e.key],Number(input.min),Number(input.max));
    roleSetConfig(key,next);
    track.children[next-Number(input.min)].focus({preventScroll:true});
  };
  let drag=null,slid=false;
  track.addEventListener("click",e=>{
    if(slid && e.detail){e.preventDefault();e.stopPropagation();}
    slid=false;
  },true);
  track.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    const button=e.target.closest("button");
    if(!button)return;
    slid=false;
    drag={id:e.pointerId,start:e.clientX,active:false,previous:control.classList.contains("unset")?null:input.valueAsNumber};
    track.dataset.adjusting="true";
    button.setPointerCapture(e.pointerId);
  };
  track.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.active&&Math.abs(e.clientX-drag.start)<5)return;
    drag.active=true;
    const rect=track.getBoundingClientRect();
    const i=Math.floor((e.clientX-rect.left)/rect.width*track.childElementCount);
    const next=roleInteger(i+Number(input.min),Number(input.min),Number(input.max));
    if(next!==input.valueAsNumber||control.classList.contains("unset")) paintRoleLevel(input,next);
  };
  track.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const moved=drag.active;drag=null;
    if(!moved)return;
    // 捕获指针后 click 会回到起点，避免把滑动结果改回原值。
    slid=true;
    roleSetConfig(key,input.value);
  };
  track.onlostpointercapture=track.onpointercancel=e=>{
    if(drag?.id===e.pointerId){paintRoleLevel(input,drag.previous);drag=null;}
    delete track.dataset.adjusting;
    if(ROLE_DIALOG?.refreshPending&&track.isConnected){
      // 等待当前指针的 click 先写入手动配置。
      requestAnimationFrame(()=>{if(track.isConnected&&ROLE_DIALOG?.refreshPending)renderRoleDialog(true);});
    }
  };
}
function bindRoleConfigControls(root,cfg){
  root.querySelectorAll('input[type="range"][data-role-field]').forEach(input=>bindRoleLevel(input,cfg[input.dataset.roleField]));
  root.querySelectorAll('[data-role-level]').forEach(b=>b.onclick=()=>roleSetConfig(b.dataset.roleLevel,b.dataset.level));
  const trigger=root.querySelector('#roleWeaponPicker');
  if(trigger) trigger.onclick=()=>{
    ROLE_DIALOG.weaponPicker=!ROLE_DIALOG.weaponPicker;
    renderRoleDialog();
    const desktopSearch=ROLE_DIALOG.weaponPicker&&!window.matchMedia('(max-width:660px)').matches;
    document.getElementById(desktopSearch?'roleWeaponSearch':'roleWeaponPicker')?.focus({preventScroll:true});
  };
  const filter=()=>{
    const q=(ROLE_DIALOG.weaponQuery||'').trim().toLocaleLowerCase(),rank=ROLE_DIALOG.weaponRank||0;
    let count=0;root.querySelectorAll('[data-weapon-id]').forEach(b=>{b.hidden=!(b.dataset.weaponName.toLocaleLowerCase().includes(q)&&(!rank||Number(b.dataset.rank)===rank));if(!b.hidden)count++;});
    const empty=root.querySelector('#roleWeaponEmpty');if(empty)empty.hidden=count>0;
    root.querySelectorAll('[data-weapon-rank]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.weaponRank)===rank));
  };
  const search=root.querySelector('#roleWeaponSearch');if(search)search.oninput=()=>{ROLE_DIALOG.weaponQuery=search.value;filter();};
  root.querySelectorAll('[data-weapon-rank]').forEach(b=>b.onclick=()=>{ROLE_DIALOG.weaponRank=Number(b.dataset.weaponRank);filter();});
  const choose=(id)=>{
    const team=findTeam(ROLE_DIALOG.teamId),same=roleConfigOf(team,ROLE_DIALOG.cid).weapon.id===id;
    ROLE_DIALOG.weaponPicker=false;
    if(same)renderRoleDialog();else roleSetConfig('weaponId',id);
    document.getElementById('roleWeaponPicker')?.focus({preventScroll:true});
  };
  root.querySelectorAll('[data-weapon-id]').forEach(b=>b.onclick=()=>choose(b.dataset.weaponId));
  const clear=root.querySelector('#roleWeaponClear');if(clear)clear.onclick=()=>choose('');
  filter();
}
// 对话框只挂载一次。保留立绘、页签和焦点，更新时仅替换当前页内容。
const ROLE_PAGES=[["config","配置"],["stats","面板"],["echoes","声骸"]];
function mountRoleDossier(root,team,c){
  const portrait=window.haloStudio?.stagePortrait?.(c)||`<img class="portrait" src="${esc(charIcon(c))}" alt="">`;
  const name=esc(c.gender?c.name.split("·")[0]:c.name);
  const html=`<div class="role-dossier">
    <div class="rd-hero">
      <div class="rd-visual" aria-hidden="true">
        <div class="rd-orbit"></div>
        <svg viewBox="0 0 300 104" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".7">
          <path d="M-5 26Q55 106 150 44T305 52M-5 52Q58 -12 150 56T305 40M-5 58Q65 15 150 52T305 30"/>
          <path stroke-dasharray="1 3" d="M0 66Q68 -13 150 52T300 46M0 40Q55 116 150 60T300 20"/>
        </svg>${portrait}
      </div>
      <div class="rd-caption">
        <div class="rd-kicker"><svg viewBox="0 0 36 20" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M0 10h4m3-3v6m3-8v10m3-7v4m3-11v18m3-15v12m3-9v6m3-8v10m3-8v6m3-3h5"/></svg>RESONATOR</div>
        <h2 id="roleDialogTitle" aria-label="${esc(characterLabel(c))}">${name}<small></small></h2>
        <div class="rd-meta">${elementIcon(c.element)}${esc(c.element)}<i></i>${esc(c.weapon)}${c.gender?`<i></i>${esc(c.gender)}`:""}</div>
      </div>
    </div>
    <div class="rd-editor">
      <div class="rd-toolbar">
        <div class="rd-tabs" role="group" aria-label="角色档案">
          ${ROLE_PAGES.map(([key,label])=>`<button type="button" data-role-tab="${key}" aria-controls="rolePanel">${label}</button>`).join("")}
        </div>
        <button type="button" id="roleRefresh">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 00-14-3L3 10m0-6v6h6m-5 4a8 8 0 0014 3l3-3m0 6v-6h-6"/></svg><span></span></button>
        <button type="button" id="roleClose" aria-label="关闭角色详情"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14m0-14L5 19"/></svg></button>
      </div>
      <div class="rd-content" id="rolePanel"></div>
      <div class="rd-footer">
        <span class="role-source" title="手动配置仅用于当前方案和长图"></span>
        <button type="button" id="roleRestore"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 113 9"/></svg>恢复账号配置</button>
      </div>
    </div>
  </div>`;
  document.getElementById("roleDialogBody").innerHTML=html;
  const art=root.querySelector('.rd-visual img[data-fallback]');
  if(art)art.onerror=()=>{art.onerror=null;art.classList.remove("stage-art");art.src=art.dataset.fallback;};
  document.getElementById("roleClose").onclick=closeRoleDialog;
  window.haloStudio?.roleActions?.(root,team,c.id);
  root.querySelectorAll("[data-role-tab]").forEach(b=>b.onclick=()=>{
    if(ROLE_DIALOG.tab===b.dataset.roleTab&&!root.querySelector(".rd-back"))return;
    ROLE_DIALOG.tab=b.dataset.roleTab;ROLE_DIALOG.weaponPicker=false;
    renderRoleDialog();
    b.focus({preventScroll:true});
  });
  document.getElementById("roleRefresh").onclick=async()=>{
    const cid=c.id;ROLE_ACCESS=null;
    const promise=fetchRoleDetail(cid,true);renderRoleDialog();
    try{await promise;}catch(e){}roleRefreshViews();
  };
  document.getElementById("roleRestore").onclick=()=>{
    delete (team.roleConfigs||{})[c.id];save();renderTeams();renderRoleDialog();
  };
  return root.querySelector(".role-dossier");
}
function renderRoleDialog(background=false){
  const root=document.getElementById("roleDlg");if(!root) return;
  if(!ROLE_DIALOG){root.hidden=true;return;}
  if(ROLE_DIALOG.training){window.trainingOverview.showDetail(ROLE_DIALOG);return;}
  const team=findTeam(ROLE_DIALOG.teamId),c=CH_INDEX[ROLE_DIALOG.cid];
  if(!team || !c || !team.members.some(m=>m && m.id===c.id)){closeRoleDialog();return;}
  root.hidden=false;
  const cfg=roleConfigOf(team,c.id),detail=cfg.detail;
  const tab=ROLE_DIALOG.tab||"config",busy=ROLE_PENDING.has(c.id),err=ROLE_ERRORS.get(c.id)||"";
  if(!ROLE_DIALOG.dossier?.isConnected)ROLE_DIALOG.dossier=mountRoleDossier(root,team,c);
  const card=ROLE_DIALOG.dossier,content=card.querySelector('.rd-content');
  const refresh=card.querySelector('#roleRefresh'),restore=card.querySelector('#roleRestore');
  card.querySelector('#roleDialogTitle small').textContent=detail.level?"Lv."+detail.level:"";
  refresh.disabled=busy||!KURO_CRED.token;
  refresh.title=KURO_CRED.token?"读取账号配置":"登录库街区后可读取账号配置";
  refresh.querySelector("span").textContent=busy?"读取中…":"读取账号";
  card.querySelector(".role-source").textContent=cfg.manual?"含手动配置":cfg.source==="account"?"账号配置":cfg.source==="snapshot"?"配置快照":"本机配置";
  restore.hidden=tab!=="config"||!!ROLE_DIALOG.weaponPicker;
  restore.disabled=!cfg.manual;
  const tabs=card.querySelector('.rd-tabs'),index=ROLE_PAGES.findIndex(([key])=>key===tab);
  const previous=Number(tabs.dataset.index??index);
  tabs.dataset.index=index;
  tabs.style.setProperty("--tab",index);
  tabs.querySelectorAll('button').forEach(b=>b.setAttribute("aria-pressed",b.dataset.roleTab===tab));
  const view=ROLE_DIALOG.weaponPicker?"weapons":tab;
  const changed=content.dataset.view!==view;
  // 后台的全队同步可能在编辑期间完成，不抢走图鉴搜索或拖动焦点。
  if(background&&!changed){
    if(content.querySelector('.rd-back,[data-adjusting]')||document.activeElement?.matches('.rd-equipment input')){
      ROLE_DIALOG.refreshPending=true;
      return;
    }
    if(ROLE_DIALOG.detailAt===detail.at&&ROLE_DIALOG.error===err)return;
  }
  ROLE_DIALOG.detailAt=detail.at;
  ROLE_DIALOG.error=err;
  ROLE_DIALOG.refreshPending=false;
  const scroll=changed?0:content.scrollTop;
  content.dataset.view=view;
  content.getAnimations?.().forEach(animation=>animation.cancel());
  const weapons=ROLE_DIALOG.weaponPicker?Object.values(ROLE_WEAPONS).filter(w=>w.type===c.weapon):[];
  content.innerHTML=(err?`<div class="role-read-error" role="status">${esc(err)}</div>`:"")+
    (tab==="config"?roleConfigHTML(c,cfg,weapons):tab==="stats"?roleStatsHTML(detail.stats||[]):roleEchoesHTML(c,detail));
  content.querySelectorAll("[data-role-field]").forEach(el=>el.onchange=()=>roleSetConfig(el.dataset.roleField,el.value));
  if(tab==="config")bindRoleConfigControls(content,cfg);
  const level=content.querySelector('.rd-equipment input');
  if(level)level.onblur=()=>requestAnimationFrame(()=>{
    if(level.isConnected&&ROLE_DIALOG?.refreshPending)renderRoleDialog(true);
  });
  content.scrollTop=scroll;
  if(index!==previous&&content.animate&&matrixMotionAllowed()){
    const x=index>previous?20:-20;
    content.animate([{opacity:.08,transform:`translateX(${x}px)`},{opacity:1,transform:"none"}],
      {duration:290,easing:"cubic-bezier(.18,.74,.22,1)"});
  }
}
function openRoleDialog(teamId,cid){
  const team=findTeam(teamId);
  if(!team || !team.members.some(member=>member && member.id===cid)) return;
  if(ROLE_DIALOG) closeRoleDialog();
  closeTeamPop();ROLE_DIALOG={teamId,cid,tab:"config",focus:document.activeElement};
  renderRoleDialog();document.getElementById("roleClose").focus();
  if(KURO_CRED.token && KURO.user && !ROLE_CACHE.roles[cid] && !ROLE_ERRORS.has(cid)) {
    const promise=fetchRoleDetail(cid,false);renderRoleDialog();promise.catch(()=>{}).finally(roleRefreshViews);
  }
}
function closeRoleDialog(){
  const prior=ROLE_DIALOG;ROLE_DIALOG=null;const root=document.getElementById("roleDlg");if(root) root.hidden=true;
  if(prior?.training){
    document.getElementById("roleDialogBody").textContent="";
    window.trainingOverview.returnFocus(prior.cid);
  }else if(prior && prior.focus && prior.focus.isConnected) prior.focus.focus({preventScroll:true});
}
function initRoleDialog(){
  roleLoadCache();const root=document.getElementById("roleDlg");if(!root) return;
  root.addEventListener("click",ev=>{if(ev.target===root) closeRoleDialog();});
  document.addEventListener("keydown",ev=>{
    if(!ROLE_DIALOG) return;
    if(ev.key==="Escape"){ev.preventDefault();ev.stopImmediatePropagation();
      const back=root.querySelector(".rd-back");
      if(back)back.click();else closeRoleDialog();
    }
    if(ev.key==="Tab"){
      const controls=[...root.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),summary,a[href]')].filter(el=>el.getClientRects().length>0);
      const first=controls[0],last=controls[controls.length-1];
      if(ev.shiftKey && document.activeElement===first){ev.preventDefault();last.focus();}
      else if(!ev.shiftKey && document.activeElement===last){ev.preventDefault();first.focus();}
    }
  },true);
}
