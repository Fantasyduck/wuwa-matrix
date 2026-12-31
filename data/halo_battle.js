/* 终焉矩阵 · 仅展示当前推演结果 */
(() => {
  "use strict";
  const tones=['#695387','#526697','#5b6c85','#4d7d9b','#aa7547'];
  const chest=`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="108" class="hb-monster" viewBox="0 0 120 108" fill="none" aria-hidden="true"><path d="m8 40 18-21 34-7 35 7 16 21-6 41-45 17-47-17Z" fill="#524359" stroke="#ffe2a1" stroke-width="3"/><path d="m8 40 52-10 51 10-51 17Z" fill="#d9b476"/><path d="m8 40 52 17 51-17-6 41-45 17-47-17Z" fill="#3a384f" stroke="#fccb78" stroke-width="2"/><path d="m18 58 42 14 42-14M60 62v36M26 22l34 8 34-9" stroke="#d6aa70" stroke-width="4"/><path d="m60 43 14 16-14 17-14-17Z" fill="#fff1c0" stroke="#9a7858" stroke-width="3"/><path d="M80 10q0 12 11 12-11 0-11 12 0-12-12-12 12 0 12-12" fill="#fff6d3"/></svg>`;
  const orbit=`<svg class="hb-orbit" viewBox="0 0 130 120" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="65" cy="61" r="47" stroke-width=".7" opacity=".62"/><circle cx="65" cy="61" r="53" stroke-width="2.8" stroke-dasharray=".75 5.2" opacity=".55"/><path d="M19 27A56 56 0 0 1 101 18M17 89A56 56 0 0 1 12 43M115 38A56 56 0 0 1 108 95" stroke-width="1.2"/><path d="M22 17 24 24 31 26 24 28 22 35 20 28 13 26 20 24ZM115 81l1 6 5 1-5 1-1 6-1-6-5-1 5-1Z" fill="currentColor" stroke="none"/></svg>`;
  const icon=(d,c='hb-icon')=>`<svg aria-hidden="true" class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const win=icon('M12 2 21 6v6c0 5-5.5 8.5-9 10-3.5-1.5-9-5-9-10V6ZM8 12l3 3 5-6');
  const next=icon('M4 12h16m-6-6 6 6-6 6');

  const wan = hp => (hp / 1e4).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
  function percent(value) {
    if (value > 0 && value < .05) return '＜0.1%';
    if (value >= 99.95 && value < 100) return '＞99.9%';
    return value.toFixed(1) + '%';
  }
  const number = n => String(n).padStart(2, '0');
  const bossBtn = f => `type="button" data-hb-wave="${esc(f.id)}" aria-haspopup="dialog" title="R${f.round} · 第 ${f.wave} 波 · ${f.name}"`;
  function image(f) {
    if (f.enemy.chest) return chest;
    const enemy = f.enemy, src = bossPortrait(enemy);
    if (!/^assets\/(boss|matrix)\//.test(src)) return '';
    return `<img class="hb-monster${src === enemy.icon ? ' hb-crop' : ''}" src="${esc(src)}" alt="" draggable="false">`;
  }

  // 保留最后一个接战轮次的全部目标，后续轮次不占用翻页空间。
  function roundsOf(sim, team) {
    const index = new Map(sim.active.map((t, i) => [t.id, {name:esc(t.name), fill:teamColor(i)}]));
    const groups = waveGroups();
    let last = groups.length - 1;
    while (last > 0 && !groups[last].waves.some(({w}) => sim.seg[w.id]?.some(s => s.damage > 1e-6))) last--;
    return groups.slice(0, last + 1).map(({round, waves}) => waves.map(({w, idx}, i) => {
      const enemy = w.enemies[0] || {};
      const label = (enemy.name || '未知目标') + (w.enemies.length > 1 ? ' ×' + w.enemies.length : '');
      const left = Math.max(0, sim.hp[w.id] ?? waveHp(w));
      const hp = (sim.seg[w.id] || []).reduce((total, s) => total + s.damage, left);
      const segments = (sim.seg[w.id] || []).filter(s => s.damage > 1e-6).map(s => ({
        ...s, ...index.get(s.team), selected:s.team === team?.id, percent:hp ? s.damage / hp * 100 : 0
      }));
      const hit = segments.find(s => s.selected);
      const killed = hp > 0 && left <= 1e-6;
      const score = hit ? scoreOfDamage(w, hit.damage) + (sim.rec[team.id].killed.includes(w.id) ? killScoreOf(w) : 0) : 0;
      return {id:w.id, wave:idx + 1, round, enemy, label, name:esc(label), tone:tones[i % tones.length],
        segments, hit, score, killed, left, hp, remaining:hp ? left / hp * 100 : 100};
    }));
  }

  // 总血线包含后续队伍的伤害。本队视图的轮次进度只计算到最后一次实际命中。
  function atTeamExit(round, lastHit, record) {
    const killed = record.killed.includes(lastHit.id);
    // 恰好击杀时 shortfall 可能已指向下一波，击杀判定优先。
    const left = killed ? 0 : record.shortfall;
    const segments = lastHit.segments.slice(0, lastHit.segments.indexOf(lastHit.hit) + 1);
    const reached = {...lastHit, killed, left, segments, remaining:left / lastHit.hp * 100};
    const snapshot = round.map(f => {
      if (f === lastHit) return reached;
      if (f.wave < lastHit.wave) return f;
      return {...f, killed:false, left:f.hp, remaining:100, segments:[]};
    });
    return {round:snapshot, reached};
  }

  // 标题、进度条和侧栏共享同一个目标。翻看已清场轮次时没有可锁定的目标。
  const targetButton = document.getElementById('modeTarget');
  const targetWave = document.getElementById('modeTargetWave');
  const targetName = document.getElementById('modeTargetName');
  targetButton.addEventListener('click', handle);
  function lockTarget(target, last, reached) {
    const wave = target || last;
    const stamp = wave ? `R${wave.round} · ${number(wave.wave)}` : '';
    const name = target ? target.label : last ? '本轮已清场' : '暂无目标';
    const changed = targetWave.textContent !== stamp || targetName.textContent !== name;
    const status = !wave ? 'empty' : !target ? 'clear' : target.killed ? 'won' : reached ? 'hit' : 'current';
    if (!changed && targetButton.dataset.status === status && targetButton.dataset.hbWave === target?.id) return;
    targetButton.dataset.status = status;
    targetButton.disabled = !target;
    if (target) targetButton.dataset.hbWave = target.id;
    else delete targetButton.dataset.hbWave;
    const desc = target ? `${reached ? '本队打到' : '当前目标'} R${target.round} · 第 ${target.wave} 波 · ${name}${target.killed ? '（本队击杀）' : ''}，查看详情` : name;
    targetButton.title = desc;
    targetButton.setAttribute('aria-label', document.querySelector('#tabs .mode-name').textContent + '，' + desc);
    if (!changed) return;
    targetWave.textContent = stamp;
    targetName.textContent = name;
    if (!matrixMotionAllowed() || !targetName.animate) return;
    const sight = targetButton.querySelector('.mode-sight');
    for (const el of [targetName, sight]) el.getAnimations().forEach(a => { if (a.id === 'hb-lock') a.cancel(); });
    targetName.animate([{opacity:.32,translate:'0 4px'}, {opacity:1,translate:'0 0'}],
      {id:'hb-lock',duration:240,easing:'ease-out'});
    sight.animate([{scale:1.14,rotate:'-32deg',opacity:.4}, {scale:1,rotate:'0deg',opacity:1}],
      {id:'hb-lock',duration:380,easing:'cubic-bezier(.14,.78,.22,1)'});
  }

  // 一波一段。用离场快照中的余量，后续队伍的伤害不会填进本队的进度条。
  function route(round, target, reached) {
    return round.map(f => {
      const partial = !f.killed && f.segments.length > 0;
      const active = f === target;
      const fill = f.killed ? 100 : partial ? Math.max(0, Math.min(100, 100 - f.remaining)) : 0;
      const status = f.killed ? '击杀' : partial ? '剩余 ' + percent(f.remaining) : '未接战';
      const label = `${f === reached ? '本队打到 ' : ''}R${f.round} 第 ${f.wave} 波 ${f.name}，${status}`;
      return `<button ${bossBtn(f)} class="hb-node${active ? (partial || reached ? ' hb-live' : ' hb-next') : ''}${f.killed ? ' hb-cleared' : ''}"${active ? ' aria-current="step"' : ''} aria-label="${label}">
        <span class="hb-disc" style="--tone:${f.tone}">${image(f)}
          ${f.killed ? `<span class="hb-done">${icon('m4.5 12.5 5 5 10-11')}</span>` : ''}
        </span>
        <span class="hb-step" aria-hidden="true"><i data-hb-part="wave-${esc(f.id)}" style="width:${fill}%"></i></span>
        <span class="hb-caption" aria-hidden="true">${partial ? '余 ' + percent(f.remaining) : f.name}</span>
      </button>`;
    }).join('');
  }

  function progress(round, f, reached) {
    const counter = `击杀 ${round.filter(f => f.killed).length} / ${round.length}`;
    const track = round.map(f => `<span><i style="width:${100 - f.remaining}%"></i></span>`).join('');
    const mobile = f
      ? `<button ${bossBtn(f)} aria-label="${reached?'本队打到':'当前目标'} R${f.round} · 第 ${f.wave} 波 · ${f.name}，${counter}"><strong>R${f.round}</strong> · ${counter}</button>`
      : `R${round[0].round} · ${counter}`;
    update('haloMobileProgress', mobile);
    const target = f ? `<button class="hb-last-foe" ${bossBtn(f)}>
      <span class="hb-dial">
        <svg class="hb-meter" viewBox="0 0 60 60" fill="none" aria-hidden="true">
          <circle cx="30" cy="30" r="28" stroke="currentColor" stroke-width="1.7" opacity=".7" stroke-dasharray=".8 3.6"/>
          <circle cx="30" cy="30" r="24" stroke="currentColor" opacity=".3" stroke-width="3"/>
          <circle class="hb-remain" cx="30" cy="30" r="24" transform="rotate(-90 30 30)" pathLength="100" stroke-width="3" stroke-linecap="round" stroke-dasharray="${f.remaining} 100"/>
          <path d="m30-2 3 5-3 4-3-4Z" fill="currentColor"/>
        </svg>${image(f)}
      </span>
      <span class="hb-label"><small>${reached ? '本队打到' : '当前目标'} · 第 ${f.wave} 波</small><b class="hb-foe-title">${f.name}</b>
        ${f.killed ? '<span class="hb-result">本队击杀</span>' : `<span class="hb-readout">剩余 <span class="hb-num">${f.left > 0 && f.left < 50 ? '＜0.01' : wan(f.left)}</span> 万</span>`}</span>
      ${icon('m9 6 6 6-6 6')}
      </button>` : `<span class="hb-complete">${win} 本轮全部击杀</span>`;
    update('haloProgress', `<div class="hb-line hb-spread hb-tiny"><b>R${round[0].round} 进度</b><span>${counter}</span></div>
      <div class="hb-round-summary">${track}</div>${target}`);
  }

  function encounter(f, all, {hint = '', reached} = {}) {
    const killer = f.segments.at(-1);
    const result = reached && !reached.killed
      ? `<span class="hb-result hb-left">离场时余 ${percent(reached.remaining)}</span>`
      : f.killed && killer
      ? `<span class="hb-result">${win}${killer.selected ? '本队' : killer.name} 击杀</span>`
      : `<span class="hb-result hb-left">${f.segments.length ? '剩余 ' + percent(f.remaining) : '未接战'}</span>`;
    // 本队条只画到离场时为止，接战队伍保留为可跳转的预告。
    const segments = reached?.segments ?? f.segments;
    const bar = segments.map(s => `<span class="hb-segment${s.selected ? ' hb-selected' : ''}" data-hb-part="${esc(f.id)}:${esc(s.team)}" style="--fill:${s.fill};width:${s.percent}%"></span>`).join('');
    const legend = f.segments.map((s,i) => {
      const handoff = i === segments.length;
      const join = i ? `<span class="hb-to">${next}${handoff ? '接战' : ''}</span>` : '';
      return `<span class="hb-contribution">${join}<button type="button" class="hb-share" style="--fill:${s.fill}" data-hb-team="${esc(s.team)}" aria-pressed="${s.selected}" title="${s.name} · 削减 ${wan(s.damage)} 万"><i></i>${s.name} <span class="hb-share-pct">${percent(s.percent)}</span></button></span>`;
    }).join('');
    const damage = f.hit && !all ? `<div class="hb-damage">本队削减 <b class="hb-num">${wan(f.hit.damage)}</b> 万 <span class="hb-turn">+${fmt(f.score)} 分</span></div>` : '';
    const position = `<span class="hb-wave-no">R${f.round} · ${number(f.wave)}</span>`;
    return `<div class="hb-encounter${f.hit ? ' hb-involved' : ''}${reached ? ' hb-reached' : ''}" style="--tone:${f.tone}">
      <button ${bossBtn(f)} aria-label="查看${f.name}详情，R${f.round} 第 ${f.wave} 波" class="hb-boss-art">${orbit}${image(f)}</button>
      <div class="hb-spec">
        ${reached ? `<div class="hb-reached-title">本队打到 <b>R${f.round}</b> · 第 ${f.wave} 波</div>` : ''}
        <div class="hb-boss-cap hb-line hb-spread"><div class="hb-target">${position}<h3>${f.name}</h3></div>${result}</div>
        ${damage}
        <div class="hb-track" aria-hidden="true">${bar}</div>
        <div class="hb-parts">${legend}</div>${hint ? `<div class="hb-tiny">${hint}</div>` : ''}
      </div>
    </div>`;
  }

  function teamRows(hits, reached, sameTeam) {
    const lead = encounter(hits[0], false, {reached});
    if (hits.length === 1) return lead;
    // 同队改分重绘时沿用当前开合状态。切队、切期后只展示最后命中的目标。
    const open = sameTeam && document.querySelector('#haloBlood .hb-history')?.open;
    return lead + `<details class="hb-history"${open ? ' open' : ''}>
      <summary aria-label="转火 ${hits.length - 1} 次，查看此前波次">
        <span class="hb-history-label"><span class="hb-expand">展开</span><span class="hb-collapse">收起</span>此前 ${hits.length - 1} 波</span>
        <span class="hb-history-mobile">转火 ${hits.length - 1} 次</span>
        ${icon('m6 9 6 6 6-6')}
      </summary>
      ${hits.slice(1).map(f => encounter(f, false)).join('')}
    </details>`;
  }

  // 切换查看范围或轮次仅影响此面板，编排顺序、分数和波次均来自现有推演。
  let whole = false, pinnedRound = null, selected, simulation, stage, exitWaves;
  const rendered = new WeakMap();
  function handle(event) {
    // 历史波次交给原生 details 展开，保留用户正在看的位置。
    const button = event.target.closest('button');
    if (!button || !event.currentTarget.contains(button)) return;
    const {hbWave, hbTeam, hbView, hbRound} = button.dataset;
    if (hbWave) openBossDialog(hbWave, 0, null, exitWaves?.get(hbWave));
    else if (hbTeam) window.haloStudio.select(hbTeam);
    else if (hbRound) showRound(+hbRound);
    else if (hbView) {
      whole = hbView === 'all';
      pinnedRound = null;
      sync(selected, simulation);
    }
  }

  // 连续改分时从屏幕上的进度接着走，击杀反馈仍以实际状态变化为准。
  function routeSnapshot(root) {
    const snapshot = new Map();
    for (const bar of root.querySelectorAll('[data-hb-part]')) {
      const target = parseFloat(bar.style.width);
      const running = bar.getAnimations().find(a => a.id === 'hb-fill');
      const progress = running?.effect.getComputedTiming().progress;
      const from = progress == null ? target : parseFloat(running.effect.getKeyframes()[0].width);
      snapshot.set(bar.dataset.hbPart, {
        fill:from + (target - from) * (progress ?? 1), cleared:!!bar.closest('.hb-cleared'),
        pending:progress != null && progress < 1 && !!bar.closest('.hb-impact')
      });
    }
    return snapshot;
  }

  // 按各段变化量分配时间，调低分数时从最右侧回退。只在本轮内过渡。
  function animateRoute(root, widths, allowImpact) {
    const changes = [];
    let distance = 0;
    // 数值重绘会替换节点，保持外环的转角和脉冲相位连续。
    root.style.setProperty('--hb-phase', -(document.timeline.currentTime || 0) + 'ms');
    for (const [index, el] of root.querySelectorAll('[data-hb-part]').entries()) {
      const previous = widths.get(el.dataset.hbPart);
      const node = el.closest('.hb-node');
      if (!previous) {
        node.querySelector('.hb-disc').animate([{opacity:0,translate:'0 4px'}, {opacity:1,translate:'0 0'}],
          {duration:240,delay:index * 36,fill:'backwards',easing:'ease-out'});
      }
      const before = previous?.fill ?? 0;
      const delta = parseFloat(el.style.width) - before;
      if (Math.abs(delta) < .0001) continue;
      // 切队、翻页和切换整轮只过渡数值。连续输入时保留尚在填充的击杀反馈。
      const killed = allowImpact && previous && (!previous.cleared || previous.pending) && node.classList.contains('hb-cleared');
      changes.push({el, node, before, delta, killed});
      distance += Math.abs(delta);
    }
    if (!distance) return;
    if (changes[0].delta < 0) changes.reverse();
    const total = Math.min(650, 190 + distance * 1.2);
    let delay = 0;
    for (const {el, node, before, delta, killed} of changes) {
      const duration = total * Math.abs(delta) / distance;
      el.animate([{width:before + '%'}, {width:el.style.width}], {
        id:'hb-fill', duration, delay, fill:'backwards', easing:changes.length === 1 ? 'ease-out' : 'linear'
      });
      delay += duration;
      if (killed) {
        node.style.setProperty('--hb-arrival', delay + 'ms');
        node.classList.add('hb-impact');
        node.querySelector('.hb-disc').addEventListener('animationend', () => node.classList.remove('hb-impact'), {once:true});
      }
    }
  }

  // 逐键输入分数时仅更新内容发生变化的容器，保留切换按钮的键盘焦点。
  function update(id, html, viewChanged = false) {
    const root = document.getElementById(id);
    const slide = id === 'haloBlood' && viewChanged;
    if (!root || (!slide && rendered.get(root) === html)) return;
    if (!rendered.has(root)) root.addEventListener('click', handle);
    const controls = () => Array.from(root.querySelectorAll('button, summary'));
    const current = root.contains(document.activeElement) ? controls().indexOf(document.activeElement) : -1;
    const animate = (id === 'haloBlood' || id === 'haloRoute') && matrixMotionAllowed() && root.animate;
    let widths;
    if (animate && id === 'haloRoute') widths = routeSnapshot(root);
    else if (animate && !slide) widths = new Map(Array.from(root.querySelectorAll('[data-hb-part]:not(details:not([open]) *)'), el => [el.dataset.hbPart, el.style.width]));
    root.innerHTML = html;
    rendered.set(root, html);
    if (current >= 0) {
      const control = controls()[current];
      // 首页和末页的翻页按钮禁用时，将焦点交给可用的另一个方向。
      const focus = control?.disabled ? control.closest('.hb-pager')?.querySelector('button:enabled') : control;
      focus?.focus({preventScroll:true});
    }
    if (!animate) return;
    if (id === 'haloRoute') return animateRoute(root, widths, !viewChanged);
    const options = {duration:300, easing:'cubic-bezier(.16,.76,.25,1)'};
    if (slide) root.querySelectorAll('.hb-encounters > .hb-encounter').forEach((el, i) => {
      el.animate([{opacity:.45, transform:'translateY(8px)'}, {opacity:1, transform:'none'}],
        {...options, delay:Math.min(i, 5) * 28, fill:'backwards'});
    });
    else root.querySelectorAll('[data-hb-part]:not(details:not([open]) *)').forEach(el => {
      const before = widths.get(el.dataset.hbPart) || '0%';
      if (before !== el.style.width) el.animate([{width:before}, {width:el.style.width}], options);
    });
  }

  function pager(rounds, i) {
    const arrow = (target, label, path) => `<button type="button" aria-label="${label}" ${target ? `data-hb-round="${target[0].round}"` : 'disabled'}>${icon(path)}</button>`;
    return `<div class="hb-pager">${arrow(rounds[i - 1], '上一轮', 'm15 6-6 6 6 6')}
      <span>R${rounds[i][0].round}　·　击杀 ${rounds[i].filter(f => f.killed).length} / ${rounds[i].length}</span>
      ${arrow(rounds[i + 1], '下一轮', 'm9 6 6 6-6 6')}</div>`;
  }

  let lastView;
  function sync(t, sim) {
    const sameTeam = selected?.id === t?.id && stage === state.stageId;
    if (!sameTeam) pinnedRound = null;
    selected = t;
    stage = state.stageId;
    simulation = sim;
    const rounds = roundsOf(sim, t);
    if (!rounds.length) {
      exitWaves = null;
      lockTarget(null, null);
      lastView = null;
      for (const id of ['haloRoute','haloProgress','haloMobileProgress','haloBlood']) update(id,'');
      return;
    }
    // 只倒排本队有伤害的波次，整轮和原始推演保留时间顺序。
    const hits = rounds.flat().filter(f => f.hit).reverse();
    const latest = rounds.at(-1);
    const fallback = hits[0]?.round ?? latest[0].round;
    const round = rounds.find(r => r[0].round === pinnedRound) || rounds.find(r => r[0].round === fallback);
    if (round[0].round !== pinnedRound) pinnedRound = null;
    const exit = !whole && hits.length ? atTeamExit(round, hits[0], sim.rec[t.id]) : null;
    const visibleRound = exit?.round || round;
    // 已打完的此前各波与整轮数据相同。当前轮次的目标及后续波用离场快照覆盖。
    exitWaves = exit ? new Map([...hits, ...visibleRound].map(f => [f.id, f])) : null;
    const target = exit?.reached || visibleRound.find(f => !f.killed);
    // 调整顺位会移动本队的起点，同样按切换视图处理，避免把前队的击杀算作本队的反馈。
    const view = JSON.stringify([stage, t?.id, whole, round[0].round, sim.active.map(team => team.id)]);
    lockTarget(target, visibleRound.at(-1), exit?.reached);
    update('haloRoute', route(visibleRound, target, exit?.reached), lastView !== view);
    progress(visibleRound, target, exit?.reached);
    const title = whole ? `R${round[0].round}　·　${round.filter(f => f.hit).length} 波涉及本队`
      : hits.length ? (hits.length > 1 ? `转火 ${hits.length - 1} 次　·　` : '') + `本队削减 ${wan(sim.rec[t.id].damage)} 万` : '';
    const focus = latest.find(f => !f.killed);
    const hint = !t ? '选择队伍查看推演' : !t.on ? '本队未上场' : !Number(t.score) ? '填写预估得分后查看本队推演' : '本队未接战';
    const rows = whole ? round.map(f => encounter(f, true)).join('')
      : exit ? teamRows(hits, exit.reached, sameTeam)
      : focus ? encounter(focus, false, {hint}) : '<div class="hb-complete">全部目标已击杀</div>';
    update('haloBlood', `<div class="hb-boss-head hb-line hb-spread">
      <div class="hb-line">${icon('M3 12h4l3-8 4 16 3-8h4')}<h3 class="hb-heading">血线推演</h3><span class="hb-tiny hb-over">${title}</span></div>
      <div class="hb-tabs" role="group" aria-label="血线范围">
        <button type="button" data-hb-view="team" aria-pressed="${!whole}">本队</button>
        <button type="button" data-hb-view="all" aria-pressed="${whole}">整轮</button>
      </div></div>
      ${whole && rounds.length > 1 ? pager(rounds, rounds.indexOf(round)) : ''}
      <div class="hb-encounters${whole ? ' hb-all' : ''}">${rows}</div>`, lastView !== view);
    lastView = view;
  }

  function showRound(round) {
    whole = true;
    pinnedRound = Number(round);
    if (simulation) sync(selected, simulation);
  }
  window.haloBattle = {sync, showRound, chestIcon:'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(chest)};
})();
