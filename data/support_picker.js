/* 在原有回路窗口内编辑草稿。按确认才替换回路和占用疲劳。 */
const supportPicker = (() => {
  const support=matrixSupport;
  const arrow='<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  const face=c=>resonatorFace(c,c.name);
  function option(team){
    const rule=support.config();
    if(!rule)return '';
    const selected=support.selected(team), used=support.usage().users;
    const available=rule.limit-used.length;
    const text=selected ? (support.names(team)||'待补全支援名单') : '消耗 3 位指定五星角色的全部疲劳值';
    return `<button class="support-choice" type="button" data-support-open role="radio" aria-checked="${selected}">
      <img src="${rule.iconUrl}" alt="">
      <span class="support-heading"><b>算力支援</b><small>特殊回路</small></span>
      <span class="support-effect">敌人受到伤害最终提升 <strong>${rule.gain}</strong></span>
      <span class="support-desc">${esc(text)}</span>
      <span class="support-count">${selected?'已选 · ':''}剩余 ${available} / ${rule.limit} 次 ${arrow}</span>
    </button>`;
  }

  function summary(team){
    const members=(team.supportIds||[]).map(id=>CH_INDEX[id]).filter(Boolean);
    const error=support.check(team,team.supportIds);
    const status=!members.length?'支援名单待补全':error || (team.on?'最终伤害 +'+support.config().gain:'待命 · 不占用次数');
    return `<span class="support-faces">${members.map(face).join('')}</span>
      <span class="support-names">${esc(support.names(team)||'算力支援')}</span>
      <span class="support-status${error?' needs-edit':''}">${esc(status)}</span>${arrow}`;
  }

  function open(team,body){
    const rule=support.config(),used=support.usage(team);
    const active=support.selected(team);
    const full=used.users.length>=rule.limit;
    const ids=active ? [...team.supportIds] : [];
    const goBack=()=>{
      openBuffDialog(team.id);
      body.querySelector('[data-support-open]').focus({preventScroll:true});
    };
    const candidates=rule.roles.map(id=>CH_INDEX[id]).filter(Boolean).map(c=>{
      const reason=support.unavailable(c.id,team,used);
      const owner=used.assigned.get(c.id)||used.deployed.get(c.id);
      return {c,reason,owner};
    });
    candidates.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason));
    const total=candidates.filter(item=>!item.reason).length;
    const current=support.buffOf(team);
    const replace=current&&!active ? '将替换「'+current.name+'」' : '与通常回路互斥';
    const roster=support.hasRoster()?'仅可选择已拥有的角色':'未同步持有名单，请只选已拥有的角色';
    body.querySelector('#buffDialogTitle').textContent=rule.name;
    body.querySelector('.buff-dialog-head>div>span').textContent='MATRIX / SUPPORT';
    body.querySelector('.buff-options').outerHTML=`<section class="support-editor">
      <div class="support-info">
        <div class="support-rule">
          <strong>敌人受到伤害最终提升 <em>${rule.gain}</em></strong>
          <span>本阶段剩余 ${rule.limit-support.usage().users.length} / ${rule.limit} 次</span>
        </div>
        <p>选择 3 位未出战、疲劳值全满的指定五星共鸣者，消耗其全部疲劳值。${esc(replace)}。</p>
        <div class="support-slots" aria-label="已选支援角色"></div>
      </div>
      <div class="support-tools">
        <span>可用 <b>${full?0:total}</b> 人</span>
        <small>${roster}</small>
        <label><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="m12 12 6 6"/></svg>
          <input type="search" aria-label="搜索支援角色" placeholder="搜索支援角色" autocomplete="off"></label>
      </div>
      <div class="support-grid" role="group" aria-label="支援候选">
        ${candidates.map(({c,reason,owner})=>{
          const label=[c.name,reason,owner?.name].filter(Boolean).join(' · ');
          return `<button type="button" class="support-role" data-support-role="${c.id}"
              title="${esc(label)}" aria-label="${esc(label)}">
            ${face(c)}<span>${esc(c.name)}</span>${reason?`<small>${reason}</small>`:''}
          </button>`;
        }).join('')}
        <p hidden>没有匹配的支援角色</p>
      </div>
      <footer class="support-footer">
        <p role="status"></p>
        <button type="button" data-support-back>返回回路</button>
        ${active?'<button type="button" data-support-clear>解除支援</button>':''}
        <button type="button" data-support-confirm></button>
      </footer>
    </section>`;
    const slots=body.querySelector('.support-slots');
    const grid=body.querySelector('.support-grid');
    const buttons=[...grid.querySelectorAll('[data-support-role]')];
    const input=body.querySelector('input');
    const confirm=body.querySelector('[data-support-confirm]');
    const message=body.querySelector('.support-footer p');
    const back=body.querySelector('[data-support-back]');
    back.onclick=goBack;
    if(active)body.querySelector('[data-support-clear]').onclick=()=>selectTeamBuff(team.id,'');
    input.oninput=()=>{
      const key=input.value.trim().toLowerCase();
      buttons.forEach((btn,i)=>{
        const c=candidates[i].c;
        btn.hidden=![c.name,c.en,c.element].some(s=>s?.toLowerCase().includes(key));
      });
      grid.querySelector('p').hidden=buttons.some(btn=>!btn.hidden);
      grid.scrollTop=0;
    };
    function refresh(){
      const filled=ids.length===rule.size;
      const error=full || filled ? support.check(team,ids,used) : '';
      confirm.disabled=!filled || !!error;
      confirm.textContent=full?'次数已用完':filled ? (active?'保存支援':'确认支援') : `已选 ${ids.length} / ${rule.size}`;
      message.textContent=full ? '支援次数已用完 · '+used.users.map(t=>t.name).join('、')
        : error || (!team.on?'待命时不占用次数和疲劳值。'
        : total<rule.size?'可用角色不足，请先调整阵容。'
        : team.scoreIncludesKillBonus?'沿用实战得分，不重复计算支援增益。'
        : '请填写已计入增益的得分，工具不会重复加成。');
      message.classList.toggle('needs-edit',!!error || total<rule.size);
      slots.innerHTML=Array.from({length:rule.size},(_,i)=>{
        const c=CH_INDEX[ids[i]];
        if(!c)return `<span><b aria-hidden="true">＋</b>支援位 ${i+1}</span>`;
        return `<button type="button" data-remove="${c.id}" aria-label="移除${esc(c.name)}">
          ${face(c)}<span>${esc(c.name)}</span><i aria-hidden="true">×</i></button>`;
      }).join('');
      buttons.forEach((btn,i)=>{
        const picked=ids.includes(candidates[i].c.id);
        btn.setAttribute('aria-pressed',String(picked));
        btn.disabled=!picked && (full || filled || !!candidates[i].reason);
      });
    }
    function toggle(id){
      const index=ids.indexOf(id);
      if(index>=0)ids.splice(index,1);
      else if(ids.length<rule.size)ids.push(id);
      refresh();
    }
    for(const btn of buttons)btn.onclick=()=>toggle(btn.dataset.supportRole);
    slots.onclick=e=>{
      const btn=e.target.closest('[data-remove]');if(!btn)return;
      const id=btn.dataset.remove;
      toggle(id);
      const target=buttons.find(b=>b.dataset.supportRole===id&&!b.disabled&&!b.hidden);
      (target||back).focus({preventScroll:true});
    };
    confirm.onclick=()=>{
      if(!selectTeamBuff(team.id,rule.id,ids))message.textContent=support.check(team,ids)||'请重新选择支援角色';
    };
    refresh();
    back.focus({preventScroll:true});
  }
  return {open,option,summary};
})();
