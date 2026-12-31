/* 排布长图。只消费本次预览的快照，避免图片加载期间把不同方案画在一起。 */
(() => {
  'use strict';
  const WIDTH = 1080, HEADER = 421, FOOTER = 86;
  const PORTRAIT_W = 104, PORTRAIT_H = 134;
  const song = '"Songti SC","STSong","SimSun","Source Han Serif SC",serif';
  const ui = '"Noto Sans SC","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
  const din = 'Bahnschrift,"DIN Alternate",Arial,sans-serif';
  const gold = '#efca91', milk = '#fff0cd', ink = '#f5f5fb', muted = '#b7c4dd';
  const soft = '#a7b5d0', mint = '#78dfc9', blue = '#aec8ff';
  const elementColors = {
    热熔:'#ff9576', 衍射:'#ffe193', 气动:'#79ddc7', 导电:'#b49bfd', 湮灭:'#e68fbd', 冷凝:'#8acbff'
  };
  const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits:0 });
  const number = n => Number.isFinite(Number(n)) ? numberFormat.format(n) : '—';
  const positive = n => Number.isFinite(Number(n)) ? Math.max(0, Number(n)) : 0;
  const pad = n => String(n).padStart(2, '0');
  const hasValue = value => value != null && value !== '—' && value !== '';
  const hasMembers = team => team.members?.some(Boolean);
  const supportHeight = team => team.support ? 64 : 0;
  const teamHeight = (team, rich) =>
    (hasMembers(team) ? (rich ? 288 : 152) : (rich ? 128 : 73)) + supportHeight(team);
  const remaining = wave => Math.min(positive(wave.hp), positive(wave.left ?? wave.hp));
  const killed = wave => wave.hp > 0 && remaining(wave) <= 1e-6;
  const percent = (left, full) => {
    const pct = left / full * 100;
    if (pct > 0 && pct < .05) return '<0.1%';
    if (pct > 99.95 && pct < 100) return '>99.9%';
    return pct.toFixed(1) + '%';
  };

  // 高度与绘制共用行高，两个版本都保留没有角色但已上场的队伍。
  function measure(info, kind) {
    const rich = kind === 'all';
    const rows = info.rows || [];
    const rounds = (info.rounds || []).filter(group => group.waves?.length);
    const waves = rounds.flatMap(group => group.waves.map(w => ({ ...w, round:group.round })));
    const teamSpace = rows.length ? rows.reduce((h, team) => h + teamHeight(team, rich), 0) : 84;
    const roundHeight = rich ? 184 : 144;
    const roundSpace = rounds.length ? 92 + rounds.length * roundHeight : 142;
    const columnRows = Math.ceil(waves.length / 2);
    const waveSpace = rich && waves.length ? 108 + columnRows * 53 : 0;
    const height = HEADER + 78 + teamSpace + roundSpace + waveSpace + FOOTER;
    return { rich, rows, rounds, waves, teamSpace, roundHeight, columnRows, height };
  }

  // 只缓存导出所需的 2× 局部。把眼睛放在上半部，给发饰和肩部留出空间。
  function cropPortrait(img, [fx, fy]) {
    const canvas = document.createElement('canvas');
    canvas.width = PORTRAIT_W * 2;
    canvas.height = PORTRAIT_H * 2;
    const g = canvas.getContext('2d');
    const w = img.naturalWidth, h = img.naturalHeight;
    const ratio = PORTRAIT_W / PORTRAIT_H;
    const sw = Math.min(w, h*ratio, Math.max(canvas.width, w*.38));
    const sh = sw/ratio;
    const sx = Math.max(0, Math.min(w-sw, fx*w - sw*.5));
    const sy = Math.max(0, Math.min(h-sh, fy*h - sh*.39));
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  function paintMatrixPoster(canvas, info, art = {}, options = {}) {
    const { rich, rows, rounds, waves, teamSpace, roundHeight, columnRows, height } = measure(info, options.kind);
    const scale = options.scale === 1 ? 1 : 2;
    canvas.width = WIDTH * scale;
    canvas.height = height * scale;
    const g = canvas.getContext('2d', { alpha:false });
    if (!g || g.isContextLost?.()) throw new Error('无法创建画布，请降低清晰度或减少上场队伍后重试。');
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.imageSmoothingQuality = 'high';

    function paint(x, y, endX, endY, stops) {
      const grad = g.createLinearGradient(x, y, endX, endY);
      stops.forEach(([p, c]) => grad.addColorStop(p, c));
      return grad;
    }

    function box(x, y, w, h, color) {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    }

    function path(points, color, width = 1, fill = false) {
      g.beginPath();
      g.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i+1]);
      if (fill) {
        g.fillStyle = color;
        g.fill();
      } else {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.stroke();
      }
    }

    function disk(x, y, r, color, outline, weight = 1) {
      g.beginPath();
      g.arc(x, y, r, 0, 2 * Math.PI);
      if (color) { g.fillStyle = color; g.fill(); }
      if (outline) { g.strokeStyle = outline; g.lineWidth = weight; g.stroke(); }
    }

    // 普通长名略微缩放，极长的自定义名称按字符截断；分数保留所有位数。
    function word(value, x, y, size, color = ink, weight = 500, align = 'left',
                  width = 992, family = ui, italic = false, tracking = 0) {
      g.save();
      g.font = (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + family;
      g.textAlign = align;
      g.textBaseline = 'middle';
      g.fillStyle = color;
      if ('letterSpacing' in g) g.letterSpacing = tracking + 'px';
      let text = String(value ?? '—');
      if (family !== din && g.measureText(text).width > width * 1.25) {
        let prefix = '';
        for (const ch of text) {
          if (g.measureText(prefix + ch + '…').width > width * 1.12) break;
          prefix += ch;
        }
        text = prefix + '…';
      }
      const span = Math.min(width, g.measureText(text).width);
      g.fillText(text, x, y, width);
      g.restore();
      return span;
    }

    function digit(value, x, y, size, color = ink, align = 'left', width = 560, italic = false) {
      word(value, x, y+1, size, color, 700, align, width, din, italic);
    }

    function image(key, x, y, w, h) {
      const img = key && art[key];
      if (!img || img.complete === false || img.naturalWidth === 0) return false;
      g.drawImage(img, x, y, w, h);
      return true;
    }

    function rule(y) {
      box(44, y, 992, 1.5, paint(44, 0, 1036, 0,
        [[0,'#e9c484'], [.14,'#e1c79b70'], [.82,'#abbfe731'], [1,'#d6bb8da3']]));
    }

    function section(text, y) {
      path([45,y+14,54,y-14,60,y-14,51,y+14], gold, 1, true);
      path([57,y+14,66,y-14,68,y-14,59,y+14], '#efc88894', 1, true);
      word(text, 82, y, 33, ink, 700, 'left', 500, song, false, 2);
    }

    function background() {
      box(0, 0, WIDTH, height, paint(0, 0, 970, height,
        [[0,'#172034'], [.42,'#111726'], [1,'#1b253d']]));
      for (let y = 368; y < height; y += 44) {
        for (let x = 13; x < WIDTH; x += 44) box(x, y, 2, 1.5, '#bdc9f41a');
      }
      for (let i = 0; i < 10; i++) {
        g.beginPath();
        g.moveTo(0, height-52+6*i);
        g.bezierCurveTo(570, height+135, 856, height-20, WIDTH, height-178+11*i);
        g.strokeStyle = '#a0beee12';
        g.lineWidth = 1.15;
        g.stroke();
      }
      image('cover', 268, -24, 812, 400);
      box(0, 0, WIDTH, 375, paint(0, 0, WIDTH, 0,
        [[0,'#182236'], [.26,'#162035'], [.42,'#19243ac2'], [.65,'#10182b0d'], [1,'#141b3210']]));
      box(0, 0, WIDTH, 377, paint(0, 90, 0, 376,
        [[0,'#141b2c00'], [.49,'#141c2f15'], [.8,'#151e32d9'], [1,'#151e32']]));
      g.save();
      g.translate(743, 138);
      g.rotate(-.32);
      for (const [rx, ry, alpha] of [[320,180,.18], [336,187,.09], [377,213,.19], [415,233,.1]]) {
        g.beginPath();
        g.ellipse(0, 0, rx, ry, 0, 0, 2 * Math.PI);
        g.strokeStyle = 'rgba(255,218,158,' + alpha + ')';
        g.lineWidth = 1.4;
        g.stroke();
      }
      g.restore();
      const stars = [[496,37,1.8], [441,87,1.1], [524,221,2.6], [917,75,1.8], [977,33,2.2],
        [942,138,1], [1013,218,2], [399,38,1], [463,290,1.3], [609,15,1.2]];
      for (const [x, y, r] of stars) disk(x, y, r, '#ffe2accc');
    }

    function drawTier() {
      const tier = String(info.tier || '').trim();
      if (!tier) return;
      const reached = tier.startsWith('已达');
      const color = reached ? mint : tier.startsWith('填分') ? muted : gold;
      // “已达 … 档，距下一档还差 … 分”分成两行；未达档位不显示对勾。
      const [heading, detail] = tier.split(tier.includes('，') ? '，' : /(?=还差)/);
      const cy = detail ? 282 : 301;
      if (reached) path([343,cy,349,cy+6,361,cy-9], mint, 3);
      const left = reached ? 373 : 343;
      word(heading, left, cy, 21, color, 600, 'left', 610-left);
      if (detail) word(detail, left, cy+31, 20, milk, 500, 'left', 620-left);
    }

    function drawHeader() {
      const offset = image('logo', 42, 29, 45, 45) ? 0 : -56;
      word('终焉矩阵', 101+offset, 52, 33, ink, 700, 'left', 157, song, false, 3);
      box(266+offset, 40, 1.6, 24, '#e5d7bd80');
      word('队伍排布', 285+offset, 52, 22, muted, 600, 'left', 145, ui, false, 3);
      const stage = info.stage || '';
      const mode = info.mode || '奇点扩张';
      let modeX = 46;
      if (stage) {
        const span = word(stage, 46, 111, 23, gold, 600, 'left', 235, ui, false, 1.5);
        const start = Math.max(195, 46 + span + 15);
        box(start, 110, 45, 1.5, '#eec993a8');
        modeX = start + 62;
      }
      word(mode, modeX, 111, 23, gold, 600, 'left', 535-modeX, song, false, 2);
      word(info.theme || info.title || '队伍排布', 42, 171, 62, ink, 700, 'left', 510, song, false, 7);
      word('最终估计得分', 48, 240, 23, muted);
      digit(number(info.total), 41, 298, 86, paint(45, 262, 210, 335, [[0,'#fff7db'], [1,'#f4ca86']]), 'left', 274, true);
      drawTier();
      rule(348);
      box(0, 350, WIDTH, 71, paint(0, 0, WIDTH, 0, [[0,'#233149'], [1,'#20293f']]));
      word('上场队伍', 47, 385, 22, muted);
      digit(rows.length, 184, 385, 32, ink, 'left', 86);
      box(283, 370, 1.25, 30, '#d4daf544');
      word('击杀波数', 332, 385, 22, muted);
      digit((info.kills ?? waves.filter(killed).length) + ' / ' + waves.length, 461, 385, 32, ink, 'left', 148);
      box(622, 370, 1.25, 30, '#d4daf544');
      word('折算总伤害', 666, 385, 22, muted);
      digit(number(info.totalDamage), 1034, 385, 32, ink, 'right', 225);
    }

    function face(m, x, y, r) {
      const color = m ? elementColors[m.el] || gold : '#475472';
      disk(x, y, r, '#182133', color, 2.2);
      if (!m) {
        path([x-8,y,x+8,y], '#6f7c94', 2);
        return;
      }
      g.save();
      disk(x, y, r-2);
      g.clip();
      if (!image(m.avatar, x-r, y-r, 2*r, 2*r)) {
        const first = Array.from(String(m.name || '').trim())[0] || '?';
        word(first, x, y, r, color, 700, 'center', r*1.6, song);
      }
      g.restore();
      if (hasValue(m.chain)) {
        const badgeX = x+r*.8, badgeY = y+r*.66;
        disk(badgeX, badgeY, 14, '#182035', color, 1.8);
        digit(m.chain, badgeX, badgeY, 18, milk, 'center', 23);
      }
    }

    function shortTeam(t, y, mid, empty) {
      if (empty) {
        word('暂未编入角色', 519, mid, 22, soft, 400, 'center');
        digit(number(t.score), 868, mid, 25, muted, 'right', 85);
        word(' /  '+t.dps+' w/s', 1012, mid, 22, soft, 500, 'right', 135, din);
        return;
      }
      for (let j = 0; j < 3; j++) {
        const x = 351 + j*166, m = t.members[j];
        face(m, x, y+55, 39);
        const name = m ? String(m.name || '—').replace(/\s+·\s+[男女]$/, '') : '空位';
        word(name, x, y+118, 22, m ? ink : soft, 500, 'center', 156);
      }
      digit(number(t.score), 1012, mid-15, 41, milk, 'right', 210);
      word(t.dps+' w/s', 1012, mid+22, 23, blue, 600, 'right', 205, din);
    }

    function memberPortrait(m, x, y) {
      const portrait = art['v' + m.id];
      if (!portrait) {
        face(m, x+47, y+62, 42);
        return;
      }
      const right = x + PORTRAIT_W, bottom = y + PORTRAIT_H;
      const color = elementColors[m.el] || gold;
      g.save();
      path([x,y+12,x+12,y,right,y,right,bottom-12,right-12,bottom,x,bottom], '#182133', 1, true);
      g.clip();
      g.drawImage(portrait, x, y, PORTRAIT_W, PORTRAIT_H);
      box(x, bottom-50, PORTRAIT_W, 50, paint(0, bottom-50, 0, bottom,
        [[0,'#141c3000'], [1,'#141c30da']]));
      box(x, bottom-2, PORTRAIT_W, 2, color);
      g.restore();
      if (hasValue(m.chain)) {
        disk(right-16, bottom-15, 14, '#182035', color, 1.8);
        digit(m.chain, right-16, bottom-15, 18, milk, 'center', 23);
      }
    }

    function memberDetails(m, left, y) {
      if (!m) {
        word('空位', left+146, y+149, 23, soft, 500, 'center');
        return;
      }
      memberPortrait(m, left, y+84);
      const textX = left+116, top = y + (m.rating ? 102 : 118);
      word(m.name, textX, top, 23, ink, 600, 'left', 178);
      const equipped = image(m.icon, textX-3, top+16, 34, 34);
      const weapon = (m.weapon || '未选择武器') + (hasValue(m.refine) ? ' · '+m.refine+'阶' : '');
      word(weapon, textX+(equipped ? 34 : 0), top+33, 19, muted, 500, 'left', equipped ? 147 : 181);
      word('声骸 '+(m.echoes || '未读取'), textX, top+66, 19, muted, 500, 'left', 181);
      if (m.rating) {
        const label = /^(通用|评分)/.test(m.rating) ? m.rating : '评分 '+m.rating;
        word(label, textX, top+98, 19, blue, 600, 'left', 181);
      }
    }

    function detailedTeam(t, y, size, empty) {
      word('估计得分', 552, y+41, 20, muted, 500, 'right');
      digit(number(t.score), 691, y+41, 32, milk, 'right', 132);
      word('120 秒 DPS', 832, y+41, 19, muted, 500, 'right');
      digit(t.dps+' w/s', 1016, y+41, 30, gold, 'right', 174, true);
      if (!empty) {
        box(67, y+73, 947, 1, '#b8caee29');
        for (let j = 0; j < 3; j++) {
          const left = 69 + j*323;
          if (j) box(left-13, y+86, 1, 128, '#b8caee20');
          memberDetails(t.members[j], left, y);
        }
      }
      const base = y + size - 40;
      word((t.support ? '特殊回路  ' : '增幅回路  ')+(t.buff || '未选择'), 70, base, 20, muted, 500, 'left', 365);
      if (empty) word('暂未编入角色', 517, base, 19, soft, 500, 'center');
      word('转火 '+t.switches+' 次    ·    击杀 '+t.cleared+' 波', 1012, base, 20, muted, 500, 'right', 380);
    }

    function drawSupport(t, top) {
      const { members, desc } = t.support;
      const mid = top + supportHeight(t)/2;
      box(67, top, 947, 1, '#efca9140');
      word(rich ? '支援共鸣者' : t.buff, 70, mid, 21, gold, 600, 'left', 133);
      for (let i = 0; i < 3; i++) {
        const x = 245 + i*174, m = members[i];
        face(m, x, mid, 21);
        if (m) word(m.name, x+30, mid, 20, ink, 500, 'left', 118);
      }
      const complete = members.length === 3;
      word(complete ? desc : '支援名单待补全  '+members.length+' / 3', 1012, mid, 19,
        complete ? gold : muted, 500, 'right', 248);
    }

    function drawTeams() {
      section('上场顺序', HEADER+42);
      let y = HEADER+78;
      if (!rows.length) {
        word('还没有上场的队伍', WIDTH/2, y+34, 24, muted, 500, 'center');
        return;
      }
      if (!rich) word('共鸣者  /  共鸣链', 517, HEADER+42, 21, muted, 500, 'center');
      word(rich ? '队伍配置与推演' : '估计得分  /  120 秒 DPS', 1034, HEADER+42, 21, muted, 500, 'right');
      rows.forEach((t, i) => {
        const size = teamHeight(t, rich), empty = !hasMembers(t);
        const main = size - supportHeight(t);
        const mid = y + (rich ? 43 : main/2-4);
        const wash = paint(44, y, 1036, y, [[0, i%2 ? '#232d439f' : '#2a354eab'], [1, i%2 ? '#1b243868' : '#202a406e']]);
        path([44,y+13,57,y,1036,y,1036,y+size-22,1023,y+size-9,44,y+size-9], wash, 1, true);
        box(44, y+19, 4, size-47, t.color || blue);
        digit(pad(i+1), 69, mid, rich ? 36 : 39, empty ? soft : blue, 'left', 66, true);
        word(t.name || '队伍 '+(i+1), 142, mid, rich ? 33 : 31, empty ? muted : ink, 700, 'left', rich ? 253 : 152, song);
        if (rich) detailedTeam(t, y, main, empty);
        else shortTeam(t, y, mid, empty);
        if (t.support) drawSupport(t, y+main-9);
        y += size;
      });
    }

    function stripes(x, y, width, h) {
      g.save();
      g.beginPath();
      g.rect(x, y, width, h);
      g.clip();
      for (let a = x-h; a < x+width; a += 9) path([a,y+h,a+h,y], '#8493b2', 1.8);
      g.restore();
    }

    function drawLegend(y) {
      const colors = rows.length ? rows.slice(0,3).map(t => t.color || blue) : [blue];
      colors.forEach((color,i) => box(566+i*39/colors.length, y-5, 39/colors.length, 11, color));
      word('队伍伤害', 616, y, 20, muted);
      box(737, y-5, 39, 11, '#404e68');
      stripes(737, y-5, 39, 11);
      word('剩余血量', 787, y, 20, muted);
      box(909, y-5, 39, 11, '#344057');
      word('未接战', 959, y, 20, muted);
    }

    // 每个目标独立按自身血量换算，接力伤害不会跨过波次的分隔线。
    function drawTarget(wave, cx, y, cell) {
      const hp = positive(wave.hp), left = remaining(wave);
      const won = killed(wave), live = !won && left < hp;
      const cy = y+36, r = Math.min(31, cell*.34);
      const parts = wave.parts || [];
      const rim = live ? gold : won ? rows[parts.at(-1)?.[0]]?.color || blue : '#667591';
      g.save();
      if (live) {
        g.shadowColor = '#f9be6780';
        g.shadowBlur = 16 * scale;
      }
      disk(cx, cy, r+2, '#111a2b', rim, live ? 2.8 : 2);
      g.restore();
      g.save();
      disk(cx, cy, r, '#263149');
      g.clip();
      if (!won && !live) g.globalAlpha = .48;
      const size = wave.icon === 'chest' ? r*.9 : r;
      if (!image(wave.icon, cx-size, cy-size, size*2, size*2)) {
        digit(pad(wave.index), cx, cy, 24, muted, 'center', r*1.6);
      }
      g.restore();
      if (won) {
        const bx = cx+r*.8, by = cy+r*.7;
        disk(bx, by, 11, '#102332', '#447474', 1.4);
        path([bx-5,by,bx-1.5,by+4,bx+6,by-4], mint, 2.4);
      }

      const width = cell-12, x = cx-width/2, bar = y+78, h = 11;
      const end = x + width * (won ? 1 : live ? 1-left/hp : 0);
      g.save();
      g.beginPath();
      g.moveTo(x+5,bar);
      g.lineTo(x+width,bar);
      g.lineTo(x+width-5,bar+h);
      g.lineTo(x,bar+h);
      g.clip();
      box(x, bar, width, h, live ? '#404e68' : '#344057');
      let cursor = x;
      for (const [id, dmg] of parts) {
        if (cursor >= end) break;
        const span = Math.min(end-cursor, width*positive(dmg)/hp);
        box(cursor, bar, span, h, rows[id]?.color || blue);
        cursor += span;
      }
      if (live) stripes(end, bar, x+width-end, h);
      g.restore();
      if (live) {
        const mid = bar-5;
        g.save();
        g.shadowColor = '#ffcc73';
        g.shadowBlur = 8*scale;
        path([end-6,mid,end,mid-6,end+6,mid,end,mid+6], milk, 1, true);
        g.restore();
      }
      word(live ? '余 '+percent(left,hp) : wave.name, cx, y+112, 21,
        live ? gold : won ? ink : soft, live ? 700 : 500, 'center', cell-8);
    }

    function drawRound(group, y) {
      const lives = group.waves, targets = group.targets || lives;
      const cleared = lives.filter(killed).length;
      const complete = cleared === targets.length;
      const cell = 850 / targets.length;
      digit('R'+group.round, 98, y+45, 41, blue, 'center', 104, true);
      word('击杀 '+cleared+' / '+targets.length, 98, y+84, 20, complete ? mint : muted, 600, 'center', 116);
      box(168, y+22, 1.5, 82, '#abc3f032');
      targets.forEach((wave,i) => drawTarget(wave, 186+(i+.5)*cell, y, cell));
      if (rich) {
        const total = lives.reduce((s,w) => s + positive(w.hp), 0);
        const active = lives.find(w => !killed(w) && remaining(w) < w.hp);
        const potential = lives.reduce((s,w) => s + positive(w.score), 0);
        const scope = active || cleared ? '接战 '+lives.length+' 波' : '本轮 '+targets.length+' 波';
        word(scope+'    ·    满血 '+number(total)+'    ·    可提供 '+number(potential)+' 分', 46, y+151, 20, muted, 500, 'left', 655);
        const status = !total ? '无血量数据' : complete ? '已清空' : active
          ? active.name+'  余血 '+number(remaining(active)) : cleared ? '下一波  '+targets[cleared].name : '未接战';
        word(status, 1034, y+151, 20, active ? gold : soft, 500, 'right', 316);
      }
    }

    function waveStatus(wave) {
      if (!(wave.hp > 0)) return '—';
      if (killed(wave)) return '击杀';
      const left = remaining(wave);
      return left >= wave.hp-1e-6 ? '未触及' : '残 '+percent(left, wave.hp);
    }

    function drawWaves(y) {
      section('逐波详情', y+32);
      word('按首个造成伤害的队伍归属', 1034, y+32, 20, muted, 400, 'right');
      for (const x of [45,560]) {
        word('波次', x, y+80, 20, soft);
        word('敌人', x+119, y+80, 20, soft);
        word('首攻队伍', x+266, y+80, 20, soft);
        word('状态', x+474, y+80, 20, soft, 500, 'right');
      }
      waves.forEach((wave, j) => {
        const x = j < columnRows ? 45 : 560, cy = y + 108 + (j%columnRows)*53;
        const owner = rows[wave.team];
        box(x, cy, 474, 1, '#bdcbea30');
        digit(pad(wave.index), x, cy+26, 23, ink, 'left', 45);
        digit('R'+wave.round, x+53, cy+26, 20, soft, 'left', 55);
        word(wave.name, x+119, cy+26, 21, ink, 500, 'left', 142);
        disk(x+274, cy+26, 6, owner?.color || soft);
        word(owner?.name || '未覆盖', x+291, cy+26, 20, muted, 500, 'left', 88);
        const color = killed(wave) ? mint : remaining(wave) >= wave.hp ? soft : gold;
        word(waveStatus(wave), x+474, cy+26, 20, color, 600, 'right', 90);
      });
    }

    background();
    drawHeader();
    drawTeams();
    const roundsY = HEADER + 78 + teamSpace;
    section('轮次血线', roundsY+45);
    if (rounds.length) {
      drawLegend(roundsY+45);
      rounds.forEach((group,i) => {
        const y = roundsY+92+i*roundHeight;
        if (i) box(44, y-10, 992, 1, '#adc1ec30');
        drawRound(group, y);
      });
      if (rich) drawWaves(roundsY+92+rounds.length*roundHeight);
    } else {
      word('暂无波次数据', WIDTH/2, roundsY+96, 23, muted, 500, 'center');
    }
    rule(height-FOOTER+5);
    word('终焉矩阵  ·  队伍排布器', 44, height-FOOTER+45, 20, muted, 600);
    word([info.source,info.stamp].filter(Boolean).join('    /    '), 1034, height-FOOTER+45, 19, soft, 500, 'right', 675);
    return canvas;
  }

  paintMatrixPoster.height = (info, kind) => measure(info, kind).height;
  paintMatrixPoster.cropPortrait = cropPortrait;
  window.paintMatrixPoster = paintMatrixPoster;
})();
