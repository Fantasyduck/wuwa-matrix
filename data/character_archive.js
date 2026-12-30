/* Read-only public resonator pages. Selection does not modify team configuration. */
(()=>{
  let tab='overview',skillIndex=0,skillLevel=10,chainLevel=0,statsLevel='90';
  const page=document.getElementById('characterPageBody');
  const fill=(text,params=[])=>String(text||'').replace(/\{(\d+)\}/g,(all,index)=>{const p=params[Number(index)];return p==null?all:String(Array.isArray(p)?p[Math.min(skillLevel-1,p.length-1)]:p).replace(/<[^>]*>/g,'');});
  const prose=(text,params)=>esc(fill(text,params)).replace(/\n/g,'<br>');
  function archiveMarkup(){
    const id=window.ARCHIVE_CHARACTER_ID,c=CH_INDEX[id],detail=typeof CHARACTER_DETAILS!=='undefined'?CHARACTER_DETAILS[id]:null;
    if(!c)return '<p>未找到该共鸣者。</p>';
    const art=detail?.art||charIcon(c),stats=detail?.stats?.[statsLevel]||{},skills=detail?.skills||[],chains=detail?.chains||[];
    const skill=skills[Math.min(skillIndex,Math.max(0,skills.length-1))];
    const facts=detail?.info||{};
    const illustration=window.RESONATOR_ART?.[id];
    const mode=illustration?.wide?'wide':illustration?.full?'full':'feature';
    return `<div class="resonator-hero" style="--resonator-color:${EL_COLOR[c.element]||'#8a73a2'}"><img class="resonator-backdrop" src="${esc(illustration?.feature||art)}" alt="" onerror="this.hidden=true">
        <div class="resonator-art"${illustration?.feature?' data-illustration="'+mode+'"':''}>
          <img src="${esc(illustration?.feature||art)}" data-fallback="${esc(art)}" alt="${esc(characterLabel(c))}" fetchpriority="high">
        </div><div class="resonator-heading"><small>${esc(detail?.nickname||'')}</small><h1 id="characterPageTitle">${esc(characterLabel(c))}</h1><p class="resonator-stars" aria-label="${c.rank} 星">${'★'.repeat(c.rank)}</p><div class="resonator-meta"><span class="element-label">${elementIcon(c.element)}${esc(c.element)}</span><span>${esc(c.weapon)}</span><span>${esc(facts.Country||'')}</span></div><p>${prose(detail?.desc||'暂无简介')}</p></div></div>
      <div class="resonator-tabs" role="group" aria-label="角色资料分类">${[['overview','角色资料'],['skills','技能信息'],['chains','共鸣链']].map(([v,name])=>`<button type="button" data-character-tab="${v}" aria-pressed="${tab===v}">${name}</button>`).join('')}</div>
      <div class="resonator-content">${!detail?'<div class="resonator-empty">该角色的资料暂未收录。</div>':tab==='overview'?`<section class="resonator-overview"><div class="resonator-section-heading"><h2>基础面板</h2><div>${['1','90'].map(level=>`<button type="button" data-stats-level="${level}" aria-pressed="${statsLevel===level}">Lv.${level}</button>`).join('')}</div></div><div class="resonator-stat-grid">${[['Life','生命'],['Atk','攻击'],['Def','防御']].map(([key,name])=>`<div><small>${name}</small><b>${stats[key]==null?'—':fmt(Math.round(stats[key]))}</b></div>`).join('')}</div><p class="resonator-source-note">不含武器、声骸和队伍增益。</p><dl class="resonator-facts">${[['Birth','生日'],['Influence','所属'],['TalentName','异能力'],['CVNameCn','中文配音']].filter(([key])=>facts[key]).map(([key,label])=>`<div><dt>${label}</dt><dd>${esc(facts[key])}</dd></div>`).join('')}</dl></section>`:tab==='skills'?`<div class="resonator-skill-layout"><div class="resonator-skill-nav" role="group" aria-label="选择技能">${skills.map((s,i)=>`<button type="button" data-skill-index="${i}" aria-pressed="${i===skillIndex}"><span aria-hidden="true">${String(i+1).padStart(2,'0')}</span><small>${esc(s.type)}</small><b>${esc(s.name)}</b></button>`).join('')}</div><section class="resonator-skill-detail"><div class="resonator-section-heading"><div><span>${esc(skill?.type||'')}</span><h2>${esc(skill?.name||'暂无技能')}</h2></div><label class="skill-level-control">技能等级 <output>${skillLevel}</output><input id="archiveSkillLevel" type="range" min="1" max="10" value="${skillLevel}" aria-label="技能等级"></label></div><div class="resonator-prose">${prose(skill?.desc,skill?.param)}</div>${skill?.levels?.length?`<details class="skill-multipliers" open><summary>技能倍率 · Lv.${skillLevel}</summary><dl>${skill.levels.map(row=>`<div><dt>${esc(row.name)}</dt><dd>${row.param.map(p=>esc(Array.isArray(p)?p[Math.min(skillLevel-1,p.length-1)]??'—':p)).join(' / ')}</dd></div>`).join('')}</dl></details>`:''}</section></div>`:`<section class="resonator-chain-section"><div class="resonator-section-heading"><h2>共鸣链</h2><div class="chain-steps" role="group" aria-label="预览共鸣链等级">${[0,1,2,3,4,5,6].map(n=>`<button type="button" data-chain-level="${n}" aria-pressed="${chainLevel===n}">${n}</button>`).join('')}</div></div><div class="chain-grid">${chains.map(node=>`<article class="chain-card ${node.level<=chainLevel?'unlocked':''}" data-node-level="${node.level}"><span class="chain-number" aria-label="共鸣链 ${node.level}">${String(node.level).padStart(2,'0')}</span><div><h3>${esc(node.name)}</h3><p>${prose(node.desc,node.param)}</p></div></article>`).join('')}</div></section>`}</div>`;
  };
  page.addEventListener('error',({target:img})=>{
    if(!img.matches('.resonator-art img'))return;
    const fallback=img.dataset.fallback;
    if(fallback&&img.getAttribute('src')!==fallback){
      delete img.parentElement.dataset.illustration;
      delete img.dataset.fallback;
      img.src=fallback;
    }else if(!resourceImageError(img))img.hidden=true;
  },true);
  // 局部更新详情，保留目录、角色立绘、滚动位置和键盘焦点。
  function updateDetails(control){
    const old=page.querySelector('.resonator-content');
    const tabs=page.querySelector('.resonator-tabs');
    const skillScroll=old?.querySelector('.resonator-skill-nav')?.scrollLeft||0;
    const before=control.getBoundingClientRect().top;
    const fragment=document.createElement('template');
    fragment.innerHTML=archiveMarkup();
    const next=fragment.content.querySelector('.resonator-content');
    if(!next||!old||!tabs)return;
    if(control.hasAttribute('data-character-tab'))next.classList.add('motion');
    old.replaceWith(next);
    // 手机的技能目录可横滑。切换技能、倍率等级或返回技能页时仍看到当前技能。
    const nav=next.querySelector('.resonator-skill-nav');
    if(nav && nav.scrollWidth>nav.clientWidth){
      nav.scrollLeft=skillScroll;
      const item=nav.querySelector('[aria-pressed=true]');
      if(item){
        const {left,right}=nav.getBoundingClientRect(),rect=item.getBoundingClientRect();
        if(rect.left<left)nav.scrollLeft+=rect.left-left;
        else if(rect.right>right)nav.scrollLeft+=rect.right-right;
      }
    }
    const key=['data-skill-index','data-stats-level'].find(attr=>control.hasAttribute(attr));
    tabs.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.characterTab===tab)));
    const current=control.isConnected?control:next.querySelector(key?`[${key}="${control.getAttribute(key)}"]`:'#archiveSkillLevel');
    if(!current)return;
    current.focus({preventScroll:true});
    const offset=current.getBoundingClientRect().top-before;
    if(Math.abs(offset)>1)window.scrollBy({top:offset,behavior:'instant'});
  }
  page.addEventListener('click',e=>{
    const t=e.target.closest('[data-character-tab]'),s=e.target.closest('[data-skill-index]'),chain=e.target.closest('[data-chain-level]'),stats=e.target.closest('[data-stats-level]');
    if(chain){
      chainLevel=Number(chain.dataset.chainLevel);
      page.querySelectorAll('[data-chain-level]').forEach(b=>b.setAttribute('aria-pressed',String(b===chain)));
      page.querySelectorAll('.chain-card').forEach(card=>card.classList.toggle('unlocked',Number(card.dataset.nodeLevel)<=chainLevel));
      return;
    }
    if(t?.dataset.characterTab===tab)return;
    if(t)tab=t.dataset.characterTab;
    if(s)skillIndex=Number(s.dataset.skillIndex);
    if(stats)statsLevel=stats.dataset.statsLevel;
    if(t||s||stats)updateDetails(t||s||stats);
  });
  page.addEventListener('change',e=>{if(e.target.id==='archiveSkillLevel'){skillLevel=Number(e.target.value);updateDetails(e.target);}});
  page.addEventListener('input',e=>{if(e.target.id==='archiveSkillLevel')e.target.parentElement.querySelector('output').value=e.target.value;});
  document.getElementById('characterBack').onclick=()=>window.matrixNavigate('library');
  let prior='';
  window.renderCharacterArchive=()=>{if(prior!==window.ARCHIVE_CHARACTER_ID){prior=window.ARCHIVE_CHARACTER_ID;tab='overview';skillIndex=0;skillLevel=10;chainLevel=0;statsLevel='90';}page.innerHTML=archiveMarkup();};
  if(document.body.dataset.workspace==='character')window.renderCharacterArchive();
})();
