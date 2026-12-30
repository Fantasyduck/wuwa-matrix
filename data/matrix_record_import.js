/* Import normalized official teams without changing source records or guessing identities. */
const MATRIX_IMPORT_BACKUP_KEY='wuwa-matrix-import-backup-v1';
function prepareMatrixTeamImport(){
  const data=ACCOUNT_MATRIX.account===roleAccountKey()?ACCOUNT_MATRIX.data:null,mode=data?.mode;
  if(!data?.isUnlock||mode?.isUnlock===false||!mode?.hasRecord||!mode.teams?.length)throw Error('暂无可导入的实战队伍');
  if(ACCOUNT_MATRIX.busy)throw Error('请等待战绩同步完成');
  if(!MX_STAGES[String(state.stageId)]||state.mode!=='singularity')throw Error('当期矩阵数据暂不可用');
  if(mode.teams.length>64)throw Error('一次最多导入 64 支队伍');
  const support=window.matrixSupport?.config?.();
  let unknown=0,missingScores=0,unmatchedBuffs=0,pendingSupport=0,known=0;
  const teams=mode.teams.map(record=>{
    const members=[0,1,2].map(i=>{const role=record.roles?.[i];if(role&&CH_INDEX[role.id]){known++;return String(role.id);}if(role)unknown++;return null;});
    const candidates=new Set();
    for(const buff of record.buffs||[]){
      // 库街区的 roleList 是出战阵容。特殊回路与普通回路互斥，支援名单留给用户补选。
      if(support&&(String(buff.id)===support.id||buff.name?.trim()===support.name)){
        candidates.clear();
        candidates.add(support.id);
        pendingSupport++;
        break;
      }
      const id=state.buffs.find(b=>String(b.id)===String(buff.id)&&(!buff.name||b.name.trim()===buff.name.trim()));
      const matches=id?[id]:buff.name?state.buffs.filter(b=>b.name.trim()===buff.name.trim()):[];
      if(matches.length===1)candidates.add(matches[0].id);
    }
    const buff=candidates.size===1?[...candidates][0]:'';
    if((record.buffs||[]).length&&!buff)unmatchedBuffs++;
    const score=matrixNumber(record.score);if(score==null)missingScores++;
    const roleConfigs={};
    if(ROLE_CACHE.account===roleAccountKey())members.filter(Boolean).forEach(id=>{if(ROLE_CACHE.roles[id])roleConfigs[id]={snapshot:roleSnapshot(ROLE_CACHE.roles[id],id)};});
    return {members,roleConfigs,buff,supportIds:[],score:score??0,scoreIncludesKillBonus:true};
  });
  if(!known)throw Error('实战记录没有可识别的角色 ID，暂不能自动导入');
  return {teams,unknown,missingScores,unmatchedBuffs,pendingSupport};
}
function matrixImportBackup(){
  try{const saved=JSON.parse(localStorage.getItem(MATRIX_IMPORT_BACKUP_KEY)||'null'),p=saved?.payload;
    return p&&supportsMatrixPlan(p.stageId)&&Array.isArray(p.teams)&&p.teams.length&&Array.isArray(p.waves)?saved:null;
  }catch(e){return null;}
}
function importMatrixTeams(){
  const proposal=prepareMatrixTeamImport(),period=state.period.label||'当前期次';
  const warnings=[
    proposal.unknown?proposal.unknown+' 个角色未识别，将保留空槽':'',
    proposal.unmatchedBuffs?proposal.unmatchedBuffs+' 队回路无法唯一匹配，将留空':'',
    proposal.pendingSupport?proposal.pendingSupport+' 队使用「算力支援」，战绩未提供支援名单，请在导入后补选':'',
    proposal.missingScores?proposal.missingScores+' 队未提供得分，将填 0':''
  ].filter(Boolean);
  if(!confirm('将 '+proposal.teams.length+' 支实战队伍按原上场顺序导入「'+period+'」，替换当前编排，并备份当前方案。\n请确认实战记录与目标期次一致。\n实战总分已含奇藏奖励；推演会从总分中预留击杀奖励，不再额外叠加。'+(warnings.length?'\n'+warnings.join('；'):'')+'\n是否继续？'))return false;
  const previousState=JSON.parse(JSON.stringify(state)),previousRaw=localStorage.getItem(LS_KEY),previousBackup=localStorage.getItem(MATRIX_IMPORT_BACKUP_KEY);
  const payload=exportPayload();
  try{
    localStorage.setItem(MATRIX_IMPORT_BACKUP_KEY,JSON.stringify({at:Date.now(),payload}));
    const teams=proposal.teams.map((t,i)=>({...defaultTeam(i),...t,members:t.members.map(id=>id?CH_INDEX[id]:null),on:true}));
    state={...state,teams,popTeam:null,hoverTeam:null,openRound:{},openWave:{}};
    window.matrixSupport?.normalize?.(teams);
    autoSplitWaves();syncTeamNames();
    localStorage.setItem(LS_KEY,JSON.stringify(exportPayload()));
  }catch(e){
    state=previousState;
    try{if(previousRaw==null)localStorage.removeItem(LS_KEY);else localStorage.setItem(LS_KEY,previousRaw);if(previousBackup==null)localStorage.removeItem(MATRIX_IMPORT_BACKUP_KEY);else localStorage.setItem(MATRIX_IMPORT_BACKUP_KEY,previousBackup);}catch(ignored){}
    throw Error('导入未完成，本机编排已保留：'+(e.message||'本地保存失败'));
  }
  closeTeamPop();if(ROLE_DIALOG)closeRoleDialog();setPoolOpen(false);pickedChar=null;
  renderAll();renderSettings();syncModeTabs();
  if(typeof window.matrixNavigate==='function')window.matrixNavigate('planner');
  toast('已按实战顺序导入 '+proposal.teams.length+' 队'+(proposal.pendingSupport?'，请补选算力支援角色':'，实战总分已包含奇藏奖励'));
  return true;
}
function restoreMatrixTeamImport(){
  const backup=matrixImportBackup();if(!backup)throw Error('没有可恢复的导入前编排');
  if(!confirm('恢复导入前的本机编排？这会替换当前队伍和波次。'))return false;
  const previousState=JSON.parse(JSON.stringify(state)),previousRaw=localStorage.getItem(LS_KEY);
  try{
    localStorage.setItem(LS_KEY,JSON.stringify(backup.payload));
    if(!load({latest:true}))throw Error('备份内容无法载入');
    localStorage.setItem(LS_KEY,JSON.stringify(exportPayload()));
  }catch(e){state=previousState;try{if(previousRaw==null)localStorage.removeItem(LS_KEY);else localStorage.setItem(LS_KEY,previousRaw);}catch(ignored){}throw e;}
  closeTeamPop();if(ROLE_DIALOG)closeRoleDialog();setPoolOpen(false);pickedChar=null;
  renderAll();renderSettings();syncModeTabs();
  if(typeof window.matrixNavigate==='function')window.matrixNavigate('planner');
  toast(String(backup.payload.stageId)===state.stageId?'已恢复导入前编排':'已恢复队伍并套用当期矩阵，请核对增幅回路');return true;
}
