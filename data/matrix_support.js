/* S3 第一阶段。名单取自 4.0 NewTowerParam[CycleId=10].BurnableRoleIds，
   回路和上限取自 NewTowerLevel[20]。不要根据角色星级推断是否可支援。
   效果见 https://wutheringwaves.kurogames.com/en/main/news/detail/5956 */
const matrixSupport = (() => {
  const stage20 = {
    id:'38', name:'算力支援', gain:'45%',
    get desc(){return '敌人受到伤害最终提升'+this.gain+'。';},
    iconUrl:'assets/ui/equipment/support.svg', limit:2, size:3,
    roles:[
      1404,1603,1302,1304,1305,1205,1105,1505,1606,1107,1206,1506,1607,1407,
      1507,1207,1409,1608,1306,1410,1208,1411,1508,1509,1209,1210,1510,1412,
      1108,1211,1308,1511,1109,1610,1110,1413,1212,1311,1312,1512,1213,1513
    ].map(String)
  };
  function config(){
    return state.mode==='singularity' && String(state.stageId)==='20' ? stage20 : null;
  }
  function selected(team){
    return team?.buff===stage20.id && !!config();
  }
  function buffOf(team){
    return selected(team) ? config() : state.buffs.find(b=>b.id===team.buff);
  }
  function names(team){
    return (team.supportIds||[]).map(id=>CH_INDEX[id]?.name).filter(Boolean).join('、');
  }
  function hasRoster(){
    return !!(KURO.ownedIds?.length || KURO.ownedNames?.length);
  }
  // 支援先按已上场的整份编排核算，编辑时释放本队原先的三人。
  function usage(except=null,teams=state.teams,deployOnly=false){
    const deployed=new Map(), assigned=new Map(), users=[];
    for(const t of teams){
      if(!t.on)continue;
      for(const m of t.members)if(m)deployed.set(String(m.id),t);
      if(deployOnly || t===except || !selected(t))continue;
      users.push(t);
      for(const id of t.supportIds||[])assigned.set(id,t);
    }
    return {deployed,assigned,users};
  }
  function unavailable(id,team,used,checkOwned=true){
    const c=CH_INDEX[id];
    if(!c || !config()?.roles.includes(id))return '不可支援';
    if(team.members.some(m=>m && String(m.id)===id))return '本队出战';
    if(used.deployed.has(id))return '已出战';
    if(used.assigned.has(id))return '已支援';
    if(checkOwned && hasRoster() && !kuroOwnsCharacter(c))return '未拥有';
    return '';
  }
  function check(team,ids,used=usage(team),checkOwned=true){
    const rule=config();
    if(!rule)return '本阶段未开放算力支援';
    if(used.users.length>=rule.limit)return '本阶段算力支援次数已用完';
    if(ids?.length!==rule.size || new Set(ids).size!==rule.size)return '请选择三位不同的支援角色';
    for(const id of ids){
      const reason=unavailable(id,team,used,checkOwned);
      if(reason)return (CH_INDEX[id]?.name||'该角色')+' · '+reason;
    }
    return '';
  }
  // 读取旧配置、分享方案、战绩时不猜测人选。账号可能尚未加载，
  // 所有权在编辑或恢复上场时另行核验。名单缺失的战绩保留回路和次数。
  function normalize(teams,resetPeriod=false){
    const used=usage(null,teams,true);
    for(const t of teams){
      const ids=Array.isArray(t.supportIds) && t.supportIds.length===stage20.size ?
        t.supportIds.map(id=>typeof id==='string'||typeof id==='number'?String(id):'') : [];
      t.supportIds=[];
      if(t.buff!==stage20.id)continue;
      if(resetPeriod || !config() || (t.on && used.users.length>=config().limit)){
        t.buff='';
        continue;
      }
      const scope=t.on ? used : usage(null,[]);
      if(!check(t,ids,scope,false))t.supportIds=ids;
      if(t.on){
        used.users.push(t);
        for(const id of t.supportIds)used.assigned.set(id,t);
      }
    }
  }
  function activationError(team){
    const used=usage(team);
    for(const c of team.members){
      const owner=c && used.assigned.get(c.id);
      if(owner)return c.name+'正在为「'+owner.name+'」提供算力支援';
    }
    return selected(team) ? check(team,team.supportIds,used) : '';
  }
  function memberError(team,member,used=usage()){
    if(!member)return '';
    if(selected(team) && team.supportIds?.includes(member.id))return member.name+'已被本队算力支援占用';
    const owner=team.on && used.assigned.get(member.id);
    return owner ? member.name+'已被「'+owner.name+'」的算力支援占用' : '';
  }
  return {config,selected,buffOf,names,hasRoster,usage,unavailable,check,normalize,activationError,memberError};
})();
window.matrixSupport=matrixSupport;
