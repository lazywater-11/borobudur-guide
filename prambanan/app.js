/* Borobudur private guide: cards read like relief panels; narration drives a raking light over the photo. */
(() => {
  const $ = (s) => document.querySelector(s);
  const audio = $('#audio');
  let G, TL, CR, order = [], cur = -1, curImg = null, curHl = null, curSeg = -1, override = null, raf = 0;
  const store = {
    get() { try { return JSON.parse(localStorage.getItem('pb-guide') || '{}'); } catch { return {}; } },
    set(v) { try { localStorage.setItem('pb-guide', JSON.stringify(v)); } catch {} },
  };
  const P = Object.assign({ done: {}, later: [], last: null, rate: 1 }, store.get());
  const save = () => store.set(P);
  const fmt = (t) => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const OLD = { aerial: '老照片', old_1873: '1873 年老照片', menoreh: '1902 年老照片', gate: '老照片', lute_hidden: '1890 年老照片' };
  const baseKey = (k) => k.replace(/_crop$/, '');

  Promise.all(['content/guide.json', 'content/timeline.json', 'content/credits.json'].map((u) => fetch(u).then((r) => r.json())))
    .then(([g, tl, cr]) => { G = g; TL = tl; CR = cr; order = G.cards.map((c) => c.id); renderHome(); route(); });

  /* ---------------- home ---------------- */
  function mandala(level) {
    // Prambanan plan, east (the entrance) at the bottom: west row = Brahma (south, left), Shiva, Vishnu (north, right);
    // east row = the three vahana shrines; around them four rows of 224 small pervara shrines.
    const svg = $('#mandala'); let h = ''; const on = (c) => (c ? ' lit' : '');
    h += `<rect class="sq base${on(level === 0)}" x="6" y="6" width="188" height="188"/>`;
    [0, 1, 2, 3].forEach((r) => { const m = 14 + r * 9, n = [17, 15, 13, 11][r], len = 200 - 2 * m;
      for (let k = 0; k < n; k++) { const t = m + (len * (k + 0.5)) / n;
        [[t, m], [t, 200 - m], [m, t], [200 - m, t]].forEach(([x, y]) => (h += `<rect class="dot${on(level === 0)}" x="${x - 1.6}" y="${y - 1.6}" width="3.2" height="3.2"/>`)); } });
    h += `<rect class="sq${on(level === 1 || level === 2)}" x="58" y="58" width="84" height="84"/>`;
    const tower = (x, y, s, lit) => `<path class="stupa${on(lit)}" d="M${x} ${y - s} L${x + s * 0.62} ${y + s * 0.7} L${x - s * 0.62} ${y + s * 0.7} Z"/>`;
    h += tower(74, 84, 9, false) + tower(100, 82, 13, level === 2) + tower(126, 84, 9, false);
    h += tower(74, 120, 5, level === 1) + tower(100, 120, 6, level === 1) + tower(126, 120, 5, level === 1);
    h += `<g font-size="6.5"><text x="74" y="99" text-anchor="middle">梵天</text><text x="100" y="99" text-anchor="middle">湿婆</text><text x="126" y="99" text-anchor="middle">毗湿奴</text></g>`;
    h += `<text x="100" y="135" text-anchor="middle" font-size="6.5">坐骑殿</text><text x="100" y="208" text-anchor="middle">东 · 入口</text>`;
    svg.innerHTML = h;
  }

  function renderHome() {
    const lastIdx = P.last ? order.indexOf(P.last) : -1;
    const st = lastIdx >= 0 ? G.stations.find((s) => s.id === G.cards[lastIdx].station) : null;
    mandala(st ? st.level : -1);
    const total = G.cards.length, done = order.filter((id) => P.done[id]).length;
    const resumeIdx = lastIdx >= 0 ? (P.done[P.last] && lastIdx < total - 1 ? lastIdx + 1 : lastIdx) : 0;
    const rc = G.cards[resumeIdx];
    $('#resume').innerHTML = `<button>${lastIdx < 0 ? '从第 1 集开始（在车上听）' : '继续：第 ' + (resumeIdx + 1) + ' 集 · ' + rc.title}<small>${done}/${total} 张已听完 · ${G.stations.find((s) => s.id === rc.station).name}</small></button>`;
    $('#resume button').onclick = () => openCard(resumeIdx, true);
    const ol = $('#stations'); ol.innerHTML = '';
    G.stations.forEach((s, si) => {
      const cards = G.cards.map((c, i) => [c, i]).filter(([c]) => c.station === s.id);
      const li = document.createElement('li'); li.className = 'st';
      li.innerHTML = `<div class="st-h"><span class="st-n">${si === 0 ? '序' : si === G.stations.length - 1 ? '终' : si}</span><span class="st-t">${s.name}</span></div><div class="st-w">${s.where}</div><ul>${cards.map(([c, i]) =>
        `<li class="${P.done[c.id] ? 'done' : ''}"><button data-i="${i}"><span class="mk">${P.done[c.id] ? '✓' : '○'}</span><span class="tt">${i + 1}. ${c.title}</span><span class="len">${TL[c.id] ? fmt(TL[c.id].duration) : ''}</span></button></li>`).join('')}</ul>`;
      ol.appendChild(li);
    });
    ol.querySelectorAll('button[data-i]').forEach((b) => (b.onclick = () => openCard(+b.dataset.i, true)));
    const later = P.later.filter((id) => order.includes(id));
    $('#later').innerHTML = later.length ? `<h3>☆ 稍后再听（${later.length}）</h3>` + later.map((id) => `<button data-id="${id}">${G.cards[order.indexOf(id)].title}</button>`).join('') : '';
    $('#later').querySelectorAll('button').forEach((b) => (b.onclick = () => openCard(order.indexOf(b.dataset.id), true)));
    cacheStatus();
  }

  async function cacheStatus() {
    const el = $('#cache');
    if (!('serviceWorker' in navigator) || !window.caches) { el.textContent = '此浏览器不支持离线缓存，请保持联网'; return; }
    try {
      const list = await fetch('precache.json').then((r) => r.json());
      const names = await caches.keys(); let n = 0;
      for (const name of names) { const c = await caches.open(name); for (const u of list.files) if (await c.match(u)) n++; }
      n = Math.min(n, list.files.length);
      if (n >= list.files.length) { el.textContent = `✓ 已全部离线缓存（${list.files.length} 个文件），景区没信号也能用`; el.classList.add('ok'); }
      else { el.textContent = `离线缓存中 ${n}/${list.files.length}… 请连着网络停留在此页`; setTimeout(cacheStatus, 2500); }
    } catch { el.textContent = '离线缓存状态未知'; }
  }

  /* ---------------- routing ---------------- */
  function show(id) { document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id)); }
  function route() {
    const i = order.indexOf(location.hash.slice(1));
    if (i >= 0) return openCard(i, false, true);
    if (location.hash === '#credits') return showCredits();
    goHome(true);
  }
  window.addEventListener('popstate', route);
  function goHome(noPush) { audio.pause(); show('home'); renderHome(); if (!noPush) history.pushState(null, '', '#'); window.scrollTo(0, 0); }
  $('#btn-home').onclick = () => goHome(); $('#btn-home2').onclick = () => goHome();
  $('#btn-credits').onclick = () => { history.pushState(null, '', '#credits'); showCredits(); };

  /* ---------------- card ---------------- */
  function openCard(i, autoplay, noPush) {
    if (i < 0 || i >= G.cards.length) return;
    cur = i; const c = G.cards[i], st = G.stations.find((s) => s.id === c.station), tl = TL[c.id];
    P.last = c.id; save();
    if (!noPush) history.pushState(null, '', '#' + c.id);
    show('card'); $('#card-scroll').scrollTop = 0;
    $('#c-station').textContent = st.name; $('#c-count').textContent = `${i + 1} / ${G.cards.length}`;
    $('#c-title').innerHTML = (G.drama ? `<span class="ep">第 ${i + 1} 集</span>` : '') + c.title;
    $('#c-find').innerHTML = `<b>📍 怎么找</b>${c.find}`;
    $('#c-why').innerHTML = `<b>💡 为什么重要　</b>${c.why}`;
    $('#btn-later').classList.toggle('on', P.later.includes(c.id)); $('#btn-later').textContent = P.later.includes(c.id) ? '★' : '☆';
    $('#btn-prev').disabled = i === 0; $('#btn-next').textContent = i === G.cards.length - 1 ? '回到目录 ›' : '下一张 ›';
    $('#btn-next').classList.remove('pulse');
    $('#cap-prev').textContent = ''; $('#cap-now').textContent = '点 ▶ 开始播放'; $('#cap-who').textContent = '';
    override = null; curSeg = -1; curImg = null; curHl = null;
    // stage aspect follows the card's first image so wide relief panels are not letterboxed too much
    const first = c.images[0]; const sz = (CR[baseKey(first)] || {}).size;
    const ar = first.endsWith('_crop') ? 1.05 : sz ? sz[0] / sz[1] : 1.5;
    $('#stage').style.aspectRatio = String(Math.min(1.5, Math.max(0.95, ar)));
    showImage(first, null, true);
    renderChips(c); renderExtra(c); renderCredit(c);
    audio.src = tl.audio; audio.playbackRate = P.rate; $('#btn-rate').textContent = P.rate + '×';
    $('#t-dur').textContent = fmt(tl.duration); $('#t-cur').textContent = '0:00'; $('#fill').style.width = '0';
    setPlayIcon(false);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: c.title, artist: '普兰巴南 · ' + st.name, album: G.title });
      navigator.mediaSession.setActionHandler('play', () => audio.play());
      navigator.mediaSession.setActionHandler('pause', () => audio.pause());
      navigator.mediaSession.setActionHandler('nexttrack', () => openCard(cur + 1, true));
      navigator.mediaSession.setActionHandler('previoustrack', () => openCard(cur - 1, true));
    }
    if (autoplay) audio.play().catch(() => {});
  }

  function renderChips(c) {
    const hs = []; c.images.forEach((k) => (c.hotspots[k] || []).forEach((h) => hs.push([k, h])));
    $('#chips').innerHTML = hs.map(([k, h]) => `<button data-k="${k}" data-h="${h.id}">${h.label}</button>`).join('');
    $('#chips').querySelectorAll('button').forEach((b) => (b.onclick = () => {
      const si = c.segs.findIndex((s) => s.hl === b.dataset.h);
      if (si >= 0) { audio.currentTime = TL[c.id].segs[si].s + 0.05; audio.play().catch(() => {}); }
      else { override = null; showImage(b.dataset.k, b.dataset.h); }
    }));
  }

  function renderCredit(c) {
    const parts = [...new Set(c.images.map(baseKey))].map((k) => {
      if (k.startsWith('g_')) return '插画：AI 生成的浮雕风格示意图，不是真实浮雕';
      const r = CR[k]; return r ? `照片：${r.artist || '佚名'} · ${r.license} · Wikimedia Commons` : '';
    });
    $('#c-credit').textContent = [...new Set(parts)].filter(Boolean).join('　|　');
  }

  /* image + raking light */
  const imgEl = $('#c-img'), stage = $('#stage'), shade = $('#shade'), tag = $('#tag');
  function showImage(key, hlId, instant) {
    const c = G.cards[cur];
    if (key !== curImg) {
      curImg = key; imgEl.classList.add('fade');
      const n = new Image(); n.src = `assets/img/${key}.webp`;
      n.onload = () => { imgEl.style.transition = 'none'; imgEl.src = n.src; imgEl.dataset.w = n.naturalWidth; imgEl.dataset.h = n.naturalHeight; curHl = undefined; frame(hlId, true); requestAnimationFrame(() => { imgEl.style.transition = ''; imgEl.classList.remove('fade'); }); };
      const b = $('#badge'); const lab = key.startsWith('g_') ? '插画示意' : OLD[key] || '';
      b.textContent = lab; b.classList.toggle('on', !!lab);
      return;
    }
    frame(hlId, instant);
  }
  function frame(hlId, instant) {
    if (hlId === curHl) return; curHl = hlId;
    const W = stage.clientWidth, H = stage.clientHeight, w = +imgEl.dataset.w, h = +imgEl.dataset.h;
    if (!w) return;
    const s0 = Math.min(W / w, H / h);
    const hs = ((G.cards[cur].hotspots || {})[curImg] || []).find((x) => x.id === hlId);
    let s = s0, tx = (W - w * s0) / 2, ty = (H - h * s0) / 2;
    if (hs) {
      const hx = (hs.x / 100) * w, hy = (hs.y / 100) * h, rr = (hs.r / 100) * w;
      s = Math.min(Math.max(Math.min(W, H) / (rr * 2 * 1.7), s0 * 1.15), s0 * 3.2);
      tx = W / 2 - hx * s; ty = H / 2 - hy * s;
      tx = w * s >= W ? Math.min(0, Math.max(W - w * s, tx)) : (W - w * s) / 2;
      ty = h * s >= H ? Math.min(0, Math.max(H - h * s, ty)) : (H - h * s) / 2;
      const px = tx + hx * s, py = ty + hy * s, R = Math.max(rr * s * 1.15, 46);
      shade.style.background = `radial-gradient(circle at ${px}px ${py}px, rgba(255,214,150,.10) 0, rgba(255,214,150,.04) ${R * 0.7}px, rgba(8,7,6,0) ${R}px, rgba(8,7,6,.72) ${R * 1.45}px)`;
      shade.classList.add('on'); tag.textContent = hs.label; tag.classList.add('on');
    } else { shade.classList.remove('on'); tag.classList.remove('on'); }
    clearTimeout(frame.pan);
    const wide = !hs && w / h > (W / H) * 1.2;   // a long relief: fill the height and walk along it, like passing it in the gallery
    if (wide) { s = H / h; tx = 0; ty = 0; }
    if (instant) imgEl.style.transition = 'none'; else imgEl.style.transition = '';
    imgEl.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
    if (instant) requestAnimationFrame(() => (imgEl.style.transition = ''));
    if (wide) {
      const end = W - w * s, go = (to) => { imgEl.style.transition = `transform ${Math.max(8, Math.abs(end) / 22)}s linear`; imgEl.style.transform = `translate(${to}px,0px) scale(${s})`; frame.pan = setTimeout(() => go(to === 0 ? end : 0), Math.max(8, Math.abs(end) / 22) * 1000 + 600); };
      frame.pan = setTimeout(() => go(end), instant ? 900 : 1500);
    }
    document.querySelectorAll('#chips button').forEach((b) => b.classList.toggle('on', b.dataset.h === hlId && b.dataset.k === curImg));
  }
  window.addEventListener('resize', () => { const h = curHl; curHl = undefined; frame(h, true); });

  /* audio sync */
  function tick() {
    const c = G.cards[cur], tl = TL[c.id], t = audio.currentTime;
    $('#t-cur').textContent = fmt(t); $('#fill').style.width = (100 * t / tl.duration).toFixed(2) + '%';
    let ci = -1; for (let k = 0; k < tl.captions.length; k++) if (tl.captions[k].s <= t + 0.05) ci = k;
    if (ci >= 0) { const now = tl.captions[ci].text, prev = ci > 0 ? tl.captions[ci - 1].text : '';
      if ($('#cap-now').textContent !== now) { $('#cap-now').textContent = now; $('#cap-prev').textContent = prev;
        const who = tl.captions[ci].who, cast = (G.cast || {})[who]; $('#cap-who').textContent = who || ''; $('#cap-who').style.color = cast ? cast.color : ''; } }
    let si = 0; for (let k = 0; k < tl.segs.length; k++) if (tl.segs[k].s <= t + 0.05) si = k;
    if (si !== curSeg) {
      curSeg = si; override = null;
      let img = c.images[0]; for (let k = 0; k <= si; k++) if (c.segs[k].img) img = c.segs[k].img;
      showImage(img, c.segs[si].hl || null);
      if (c.type === 'mudra') { const m = c.mudras.findIndex((x) => x.img === img); if (m >= 0) pickMudra(m, true); }
    }
    if (!audio.paused) raf = requestAnimationFrame(tick);
  }
  audio.addEventListener('play', () => { setPlayIcon(true); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); });
  audio.addEventListener('pause', () => { setPlayIcon(false); cancelAnimationFrame(raf); });
  audio.addEventListener('seeked', () => { cancelAnimationFrame(raf); tick(); });
  audio.addEventListener('ended', () => {
    const c = G.cards[cur]; P.done[c.id] = true; P.later = P.later.filter((x) => x !== c.id); save();
    $('#btn-later').classList.remove('on'); $('#btn-later').textContent = '☆';
    $('#btn-next').classList.add('pulse'); showImage(curImg, null);
  });
  function setPlayIcon(on) { $('#btn-play').textContent = on ? '❚❚' : '▶'; }
  $('#btn-play').onclick = () => (audio.paused ? audio.play().catch(() => {}) : audio.pause());
  $('#btn-back10').onclick = () => { audio.currentTime = Math.max(0, audio.currentTime - 10); };
  $('#btn-rate').onclick = () => { const r = [1, 1.15, 1.3, 0.9]; P.rate = r[(r.indexOf(P.rate) + 1) % r.length]; audio.playbackRate = P.rate; $('#btn-rate').textContent = P.rate + '×'; save(); };
  const bar = $('#bar');
  const seek = (e) => { const r = bar.getBoundingClientRect(); const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; audio.currentTime = Math.max(0, Math.min(1, x / r.width)) * TL[G.cards[cur].id].duration; };
  bar.addEventListener('pointerdown', (e) => { seek(e); bar.setPointerCapture(e.pointerId); bar.onpointermove = seek; });
  bar.addEventListener('pointerup', () => (bar.onpointermove = null));
  $('#btn-prev').onclick = () => openCard(cur - 1, true);
  $('#btn-next').onclick = () => (cur === G.cards.length - 1 ? goHome() : openCard(cur + 1, true));
  $('#btn-later').onclick = () => {
    const id = G.cards[cur].id, on = P.later.includes(id);
    P.later = on ? P.later.filter((x) => x !== id) : [...P.later, id]; save();
    $('#btn-later').classList.toggle('on', !on); $('#btn-later').textContent = on ? '☆' : '★';
  };
  stage.onclick = () => (audio.paused ? audio.play().catch(() => {}) : null);

  /* ---------------- extras: stats / mudra / quiz ---------------- */
  function renderExtra(c) {
    const ex = $('#extra'); ex.innerHTML = '';
    if (c.stats) ex.innerHTML = `<div class="stats">${c.stats.map(([n, t]) => `<div class="stat"><b>${n}</b><span>${t}</span></div>`).join('')}</div>`;
    if (c.type === 'mudra') {
      const pos = ['', 3, '', 2, '', 0, '', 1, '', 4, '', 5]; // grid: N on top, W left, E right, S bottom, then 5th + top
      const btn = (i) => (i === '' ? '<button class="sp"></button>' : `<button data-m="${i}">${c.mudras[i].dir}</button>`);
      ex.innerHTML = `<div class="mudra"><div class="compass">${[btn(''), btn(3), btn(''), btn(2), '<button class="sp"></button>', btn(0), btn(''), btn(1), btn(''), btn(4), btn(''), btn(5)].join('')}</div><div class="mcard" id="mcard">点一个方向，看那一面的佛是什么手势</div></div>`;
      ex.querySelectorAll('button[data-m]').forEach((b) => (b.onclick = () => pickMudra(+b.dataset.m)));
      void pos;
    }
    if (c.type === 'quiz') renderQuiz(c);
  }
  function pickMudra(i, fromAudio) {
    const c = G.cards[cur], m = c.mudras[i];
    document.querySelectorAll('.compass button[data-m]').forEach((b) => b.classList.toggle('on', +b.dataset.m === i));
    $('#mcard').innerHTML = `<h4>${m.dir} · ${m.name}</h4><div class="who">${m.buddha}</div><div>手：${m.hand}</div><div>意思：${m.mean}</div>`;
    if (!fromAudio) { override = m.img; showImage(m.img, null); }
  }
  function renderQuiz(c) {
    const ex = $('#extra'); let qi = 0, score = 0;
    const draw = () => {
      if (qi >= c.quiz.length) {
        P.done[c.id] = true; save();
        ex.innerHTML = `<div class="score"><span class="qn">你的成绩</span><b>${score} / ${c.quiz.length}</b><div>${score >= 5 ? '可以给同事当半个导游了。' : '回去翻翻打 ✓ 的卡片，再来一次。'}</div>
          <ul>${c.quiz.map((q) => `<li>${q.explain}</li>`).join('')}</ul></div><div class="nav-cards"><button class="ghost" id="qa">再答一次</button></div>`;
        $('#qa').onclick = () => { qi = 0; score = 0; draw(); };
        return;
      }
      const q = c.quiz[qi];
      const ord = q.options.map((o, k) => k).sort((x, y) => ((x * 7 + qi * 3) % 5) - ((y * 7 + qi * 3) % 5));   // fixed shuffle so the answer is not always B
      ex.innerHTML = `<div class="quiz"><div class="qn">第 ${qi + 1} / ${c.quiz.length} 题</div><div class="q">${q.q}</div>${ord.map((k) => `<button class="opt" data-k="${k}">${q.options[k]}</button>`).join('')}<div id="qx"></div></div>`;
      ex.querySelectorAll('.opt').forEach((b) => (b.onclick = () => {
        if (ex.querySelector('.opt.right')) return;
        const k = +b.dataset.k; if (k === q.a) score++;
        ex.querySelectorAll('.opt').forEach((o) => { if (+o.dataset.k === q.a) o.classList.add('right'); else if (o === b) o.classList.add('wrong'); });
        $('#qx').innerHTML = `<div class="explain">${k === q.a ? '答对了。' : '差一点。'}${q.explain}</div><button class="primary" style="width:100%;padding:13px;border-radius:12px" id="qn">${qi === c.quiz.length - 1 ? '看成绩' : '下一题'}</button>`;
        $('#qn').onclick = () => { qi++; draw(); };
      }));
    };
    draw();
  }

  /* ---------------- credits ---------------- */
  function showCredits() {
    audio.pause(); show('credits');
    $('#credits-body').innerHTML = `<h3>关于这个讲解</h3><p>讲解内容依据维基百科、联合国教科文组织等公开资料整理；部分细节（浮雕的具体位置、传说）以现场和导游为准。短剧中的角色台词是根据传说和史诗改编的演绎，历史部分依据维基百科。</p>
      <p>标「插画示意」的图片是 AI 生成的浮雕风格示意图，用来讲现场看不到的场景，不是真实浮雕。其余照片来自 Wikimedia Commons：</p>
      <ul>${Object.entries(CR).map(([k, r]) => `<li><a href="${r.page}">${r.title}</a> — ${r.artist || '佚名'}，${r.license}</li>`).join('')}</ul>
      <p>配音：微软 Edge 神经网络语音合成，多角色分别配音。</p>`;
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
