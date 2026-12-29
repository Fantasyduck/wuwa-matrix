/* 页头与长图共用本期信息，封面与玩家的推演进度无关。 */
function matrixSeasonInfo(){
  const id=state.stageId, period=state.period, stage=MX_STAGES[id];
  const tag=period.season?.tag||'';
  const cycle=period.cycle?.name||'';
  const phase=(cycle.startsWith(tag)?cycle.slice(tag.length):cycle).trim();
  const theme=period.season?.name||'';
  const mode=period.name||(state.mode==='steady'?'稳态协议':'奇点扩张');

  // 以首轮奇藏前的最后一只 BOSS 为主视觉。在线更新尚未有对应图鉴时保留纯色底。
  let boss;
  for(const wave of stage?.waves||[]){
    if(wave.chest)break;
    boss=wave;
  }
  const detail=boss && typeof MATRIX_BOSS_DETAILS!=='undefined' && MATRIX_BOSS_DETAILS[id]?.[boss.id];
  const cover=detail?.art && String(detail.monsterId)===String(boss.monsterId)?detail.art:'';
  return {tag,phase,theme,mode,cover};
}

function renderSeasonHeader(){
  const {tag,phase,theme,mode,cover}=matrixSeasonInfo();
  const period=document.getElementById('haloPeriod');
  period.hidden=!(tag||phase||theme);
  period.querySelector('.season-tag').textContent=tag;
  period.querySelector('small').textContent=phase;
  period.querySelector('strong').textContent=theme;
  document.querySelector('#tabs .mode-name').textContent=mode;
  const art=period.querySelector('img');
  if((art.getAttribute('src')||'')===cover)return;
  art.hidden=!cover;
  if(cover){
    art.onerror=()=>{art.hidden=true;};
    art.src=cover;
  }else art.removeAttribute('src');
}
