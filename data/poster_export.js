/* 导出使用独立快照。两个版本、预览和下载共用同一次推演，不读账号凭据。 */
(() => {
  'use strict';
  const dialog = document.getElementById('posterDlg');
  const body = document.getElementById('posterBody');
  const preview = document.getElementById('posterImage');
  const status = document.getElementById('posterStatus');
  const inspect = document.getElementById('posterInspect');
  const zoom = document.getElementById('posterZoom');
  const back = document.getElementById('posterBack');
  const download = document.getElementById('posterDl');
  const openImage = document.getElementById('posterOpenImage');
  const choices = [...body.querySelectorAll('[data-poster-kind],[data-poster-scale]')];
  const poster = window.POSTER = {
    art:true, kind:'short', scale:2, busy:false, version:0, err:'', downloadUrl:'', blob:null
  };
  let snapshot = null;
  let lastZoomTrigger = zoom;

  function getSnapshot() {
    const sim = simOf();
    const period = state.period || {};
    const season = matrixSeasonInfo();
    const art = typeof MATRIX_POSTER_ART === 'undefined' ? {} : MATRIX_POSTER_ART;
    const sources = new Map([['logo', art.logo], ['cover', art[season.cover?.split('/').pop()]]]);
    const order = new Map(sim.active.map((team, index) => [team.id, index]));
    const buffs = new Map(state.buffs.map(buff => [buff.id, buff.name]));
    const special = window.matrixSupport?.config();
    function profile(m) {
      const avatar = 'c' + m.id;
      const portrait = typeof CHARACTER_PORTRAITS !== 'undefined' && CHARACTER_PORTRAITS[m.id];
      // file: 下不能把相邻文件直接画入可导出的画布，缺图使用文字回退。
      sources.set(avatar, portrait || (location.protocol !== 'file:' && charIcon(m)));
      return { name:characterLabel(m), el:m.element, avatar };
    }
    function member(team, m) {
      if (!m) return null;
      const { chain, weapon, refinement, detail } = roleConfigOf(team, m.id);
      const icon = weapon.id ? 'w' + weapon.id : '';
      if (icon && typeof WEAPON_PORTRAITS !== 'undefined') sources.set(icon, WEAPON_PORTRAITS[weapon.id]);
      const echoes = detail.echoes || [];
      const score = echoes.length ? echoScoreRole(m, detail) : null;
      return {
        ...profile(m), chain, icon, weapon:weapon.name || '未选择武器',
        refine:refinement, echoes:echoes.length ? echoes.map(e => e.cost ?? '?').join('') : detail.id && detail.echoesAvailable!==false ? '未装备' : '未读取',
        rating:score?.ready ? (score.profile.generic ? '通用 ' : '') + score.total.toFixed(2) + ' ' + score.grade : ''
      };
    }
    const rows = sim.active.map((team, index) => {
      const record = sim.rec[team.id] || {};
      let support = null;
      if (special && team.buff === special.id) {
        // 战绩可能仅记录了回路，没有三位支援者的名单。
        const ids = Array.isArray(team.supportIds) ? team.supportIds.map(String) : [];
        const members = [...new Set(ids)].filter(id => Object.hasOwn(CH_INDEX, id))
          .slice(0, 3).map(id => profile(CH_INDEX[id]));
        support = { members, desc:special.desc };
      }
      return {
        name:team.name || '队伍 ' + (index+1), score:record.score || 0, dps:roleDps(record.damage),
        color:teamColor(index), cleared:record.cleared || 0, switches:teamSwitchCount(record),
        buff:support ? special.name : buffs.get(team.buff) || '未选择', support,
        members:team.members.map(m => member(team, m))
      };
    });
    const rounds = visibleWaveGroups(sim).map(group => ({
      round:group.round,
      waves:group.waves.map(({ w, idx }) => {
        const enemies = (w.enemies || []).filter(e => e?.name);
        if (!enemies.length) return null;
        const owner = ownerOfWave(sim, w);
        return {
          index:idx+1, name:enemies.map(e => e.name).join('+'), team:order.get(owner?.id) ?? -1,
          hp:waveHp(w), left:sim.hp[w.id], score:wavePotential(w),
          parts:(sim.seg[w.id] || []).filter(s => s.damage > 1e-6).map(s => [order.get(s.team), s.damage])
        };
      }).filter(Boolean)
    })).filter(group => group.waves.length);
    const info = {
      title:period.label, stage:[season.tag, season.phase].filter(Boolean).join(' '),
      theme:season.theme, mode:season.mode, tier:document.getElementById('tierHint').textContent,
      total:sim.totalScore, totalDamage:sim.totalDamage, rows, rounds,
      source:period.source || '', stamp:new Date().toLocaleString('zh-CN', { hour12:false })
    };
    const images = {};
    const ready = Promise.all([...sources].map(async ([key, source]) => {
      if (!source) return;
      const image = new Image();
      image.src = source;
      try {
        await image.decode();
        images[key] = image;
      } catch {
        // 缺失单个资源时允许正常导出剩余内容。
      }
    }));
    return { info, images, ready };
  }

  function draw(snapshot, kind, scale) {
    const canvas = document.createElement('canvas');
    return paintMatrixPoster(canvas, snapshot.info, snapshot.images, { kind, scale });
  }

  // 保留工具脚本使用的独立导出入口，交互预览只编码一次 Blob。
  window.buildPoster = async (options = {}) => {
    const data = getSnapshot();
    await data.ready;
    const canvas = draw(data, options.kind || 'short', options.scale === 1 ? 1 : 2);
    return { canvas, url:canvas.toDataURL('image/png'), fellBack:false };
  };

  function controls() {
    for (const button of choices) {
      const { posterKind, posterScale } = button.dataset;
      const active = posterKind ? poster.kind === posterKind : poster.scale === Number(posterScale);
      button.setAttribute('aria-pressed', String(active));
      button.disabled = poster.busy;
    }
    const disabled = poster.busy || !poster.downloadUrl;
    inspect.disabled = zoom.disabled = download.disabled = disabled;
    body.setAttribute('aria-busy', String(poster.busy));
    status.classList.toggle('has-error', Boolean(poster.err));
    if (disabled) openImage.removeAttribute('href');
    else openImage.href = poster.downloadUrl;
  }

  function release() {
    const url = poster.downloadUrl;
    if (url) {
      // 已经交给浏览器下载的 URL 稍后回收，避免关闭弹窗中断保存。
      if (poster.saving) setTimeout(() => URL.revokeObjectURL(url), 60000);
      else URL.revokeObjectURL(url);
    }
    poster.saving = false;
    poster.downloadUrl = '';
    poster.blob = null;
    preview.hidden = true;
    preview.removeAttribute('src');
    openImage.removeAttribute('href');
  }

  async function regenerate() {
    const version = ++poster.version;
    const { kind, scale } = poster;
    poster.busy = true;
    poster.err = '';
    controls();
    status.textContent = '正在生成长图…';
    try {
      if (!snapshot) snapshot = getSnapshot();
      const { info, ready } = snapshot;
      document.getElementById('posterPeriod').textContent = info.theme || info.title || info.mode;
      document.getElementById('posterTeamCount').textContent = info.rows.length + ' 支队伍';
      document.getElementById('posterWaveCount').textContent = info.rounds.reduce((n,g) => n + g.waves.length, 0) + ' 波';
      await ready;
      if (version !== poster.version) return;
      const canvas = draw(snapshot, kind, scale);
      const { width, height } = canvas;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      // 预览和保存使用同一张 PNG，不让旧画布占用下一次导出的内存。
      canvas.width = canvas.height = 1;
      if (version !== poster.version) return;
      if (!blob?.size) throw new Error(scale === 2 ? '图片过大，请切换标准 1× 重试。' : '图片过大，请尝试精简版。');
      release();
      poster.blob = blob;
      poster.downloadUrl = URL.createObjectURL(blob);
      preview.src = poster.downloadUrl;
      await preview.decode();
      if (version !== poster.version) return;
      preview.alt = (kind === 'all' ? '完整版' : '精简版') + '队伍排布，最终估计得分 ' + fmt(info.total);
      preview.hidden = false;
      status.textContent = 'PNG　' + width + ' × ' + height + ' px';
    } catch (error) {
      if (version !== poster.version) return;
      release();
      poster.err = error.message || '请降低清晰度后重试。';
      status.textContent = '生成失败，' + poster.err;
    } finally {
      if (version === poster.version) {
        poster.busy = false;
        controls();
      }
    }
  }

  function enlarge(on) {
    body.classList.toggle('is-zoomed', on);
    body.querySelector('.poster-enlarged-head').hidden = !on;
    if (on) body.querySelector('.poster-enlarged-head span').textContent =
      matchMedia('(max-width:699px)').matches ? '滑动查看，长按保存' : '右键或长按图片保存';
    body.querySelector('.poster-settings').hidden = on;
    inspect.setAttribute('aria-label', on ? '返回导出设置' : '放大长图');
    body.scrollTop = body.scrollLeft = 0;
    if (dialog.open) (on ? back : lastZoomTrigger).focus({ preventScroll:true });
  }

  function setPosterOpen(on) {
    if (on === dialog.open) return;
    if (on) {
      poster.art = true;
      dialog.hidden = false;
      dialog.showModal();
      body.scrollTop = 0;
      regenerate();
    } else {
      ++poster.version;
      poster.busy = false;
      snapshot = null;
      dialog.close();
      dialog.hidden = true;
      release();
      enlarge(false);
    }
  }
  window.setPosterOpen = setPosterOpen;
  document.getElementById('btnPoster').addEventListener('click', () => setPosterOpen(true));
  document.getElementById('posterClose').addEventListener('click', () => setPosterOpen(false));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (body.classList.contains('is-zoomed')) enlarge(false);
    else setPosterOpen(false);
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) setPosterOpen(false);
  });
  for (const button of choices) button.addEventListener('click', async () => {
    if (poster.busy || (button.getAttribute('aria-pressed') === 'true' && !poster.err)) return;
    if (button.dataset.posterKind) poster.kind = button.dataset.posterKind;
    if (button.dataset.posterScale) poster.scale = Number(button.dataset.posterScale);
    await regenerate();
    if (dialog.open && [dialog, document.body].includes(document.activeElement)) button.focus({ preventScroll:true });
  });
  for (const button of [inspect, zoom]) button.addEventListener('click', () => {
    const expand = !body.classList.contains('is-zoomed');
    if (expand) lastZoomTrigger = button;
    enlarge(expand);
  });
  back.addEventListener('click', () => enlarge(false));
  openImage.addEventListener('click', () => { poster.saving = true; });
  download.addEventListener('click', () => {
    if (!poster.downloadUrl || poster.busy) return;
    const now = new Date();
    const stamp = [now.getFullYear(), now.getMonth()+1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]
      .map(n => String(n).padStart(2, '0')).join('');
    const a = document.createElement('a');
    a.download = '终焉矩阵排布_' + (poster.kind === 'all' ? '完整版' : '精简版') + '_' + poster.scale + 'x_' + stamp + '.png';
    a.href = poster.downloadUrl;
    a.hidden = true;
    dialog.append(a);
    poster.saving = true;
    a.click();
    a.remove();
    status.textContent = '已请求下载。如未保存，请点「打开图片保存」。';
  });
})();
