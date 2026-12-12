/* Magistral IT — shared behaviour: draw scenes as they are scrolled in, pencil seams between chapters, reveal copy, remember language. */
(function () {
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var paths = document.querySelectorAll('.d');
  for (var i = 0; i < paths.length; i++) paths[i].setAttribute('pathLength', '1');

  function watch(list, cls, threshold) {
    if (reduce || !list.length) return;
    if (!('IntersectionObserver' in window)) {
      for (var k = 0; k < list.length; k++) list[k].classList.add(cls);
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add(cls); io.unobserve(e.target); }
      });
    }, { threshold: threshold });
    for (var j = 0; j < list.length; j++) io.observe(list[j]);
  }
  // ── Scroll-led pencil (scenes) and pencil seams between chapters ──
  // A scene starts drawing as it comes up from the bottom of the screen. Scrolling pushes the
  // pencil forward; if the reader stops, it carries on by itself at the scene's own pace.
  // Progress never goes back, so a fast flick never leaves a half-drawn picture.
  var scenes = document.querySelectorAll('.scene');
  var items = [];
  var raf = 0, last = 0;

  function sec(v, def) {
    v = (v || '').trim();
    if (!v) return def;
    var n = parseFloat(v);
    if (isNaN(n)) return def;
    return /ms$/.test(v) ? n / 1000 : n;
  }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function out(x) { return 1 - Math.pow(1 - x, 3); }

  function prepScene(el) {
    var d = el.querySelectorAll('.d'), pp = el.querySelectorAll('.pop');
    var paths = [], pops = [], T = 0, i, cs, k, dl, t;
    for (i = 0; i < d.length; i++) {
      cs = getComputedStyle(d[i]);
      k = sec(cs.getPropertyValue('--k'), 1.6);
      dl = sec(cs.getPropertyValue('--dl'), 0) * k;
      t = sec(cs.getPropertyValue('--t'), 1.3) * k;
      paths.push({ el: d[i], dl: dl, t: t, fo: parseFloat(cs.fillOpacity) || 1, s: -1 });
      T = Math.max(T, dl + t);
    }
    for (i = 0; i < pp.length; i++) {
      cs = getComputedStyle(pp[i]);
      k = sec(cs.getPropertyValue('--k'), 1.6);
      dl = sec(cs.getPropertyValue('--dl'), 0) * k;
      pops.push({ el: pp[i], dl: dl, on: false });
      T = Math.max(T, dl + .6);
    }
    T = Math.max(T, 1);
    for (i = 0; i < paths.length; i++) { paths[i].a = paths[i].dl / T; paths[i].w = Math.max(paths[i].t / T, .02); }
    for (i = 0; i < pops.length; i++) pops[i].a = pops[i].dl / T;
    var ecs = getComputedStyle(el);
    var lift = !el.classList.contains('lean') && ecs.animationName === 'none' && ecs.transform === 'none';
    return { kind: 'scene', el: el, paths: paths, pops: pops, T: T, p: 0, tg: 0, go: false, hold: true, q: lift ? 0 : 1, lift: lift };
  }

  function hideScene(it) {
    // the scene's own gags get .play at once but stay on hold at their first frame until the scene is in view,
    // so nothing shows finished and then jumps back to the start
    it.el.classList.add('drive', 'play', 'hold');
    for (var i = 0; i < it.paths.length; i++) {
      var s = it.paths[i].el.style;
      s.strokeDasharray = '1'; s.strokeDashoffset = '1'; s.fillOpacity = '0';
    }
    for (var j = 0; j < it.pops.length; j++) it.pops[j].el.classList.add('wait');
    if (it.lift && it.q < 1) { it.el.style.opacity = '0'; it.el.style.willChange = 'opacity,transform'; }
  }

  function seamPath(w) {
    // one wobbly pencil line across the page, dashed like the old divider
    var dd = 'M0 4', x = 0, y, ph = Math.random() * 6;
    while (x < w) { x = Math.min(w, x + 18); y = 4 + Math.sin(x * .013 + ph) * 1.6 + Math.sin(x * .051 + ph * 2) * .7; dd += 'L' + x + ' ' + y.toFixed(1); }
    return dd;
  }
  function prepSeam(sec_) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    svg.setAttribute('class', 'seam'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    svg.appendChild(path);
    sec_.insertBefore(svg, sec_.firstChild);
    sec_.classList.add('seamed');
    svg.style.clipPath = 'inset(0 100% 0 0)';
    var it = { kind: 'seam', el: sec_, svg: svg, path: path, s: 0, w: 0 };
    sizeSeam(it);
    return it;
  }
  function sizeSeam(it) {
    var w = Math.round(it.svg.getBoundingClientRect().width) || 1000;
    if (w === it.w) return;
    it.w = w;
    it.svg.setAttribute('viewBox', '0 0 ' + w + ' 10');
    it.path.setAttribute('d', seamPath(w));
  }

  function finishScene(it) {
    for (var i = 0; i < it.paths.length; i++) {
      var s = it.paths[i].el.style;
      s.strokeDasharray = s.strokeDashoffset = s.fillOpacity = '';
    }
    for (var j = 0; j < it.pops.length; j++) {
      var pe = it.pops[j].el;
      if (!it.pops[j].on) { pe.classList.remove('wait'); pe.classList.add('on'); }
    }
  }

  function frame(now) {
    raf = 0;
    var dt = last ? Math.min((now - last) / 1000, .05) : .016;
    last = now;
    var vh = window.innerHeight || 800, i, it, r, busy = false;
    // read all positions first, then write: no layout thrashing
    var rects = [];
    for (i = 0; i < items.length; i++) rects.push(items[i].el.getBoundingClientRect());
    for (i = 0; i < items.length; i++) {
      it = items[i]; r = rects[i];
      if (it.kind === 'seam') {
        // the seam follows the scroll, and once begun it finishes by itself
        var s = Math.min(1, Math.max(it.s + (it.s > 0 ? dt / 1.1 : 0), clamp((vh * .97 - r.top) / (vh * .4))));
        if (s !== it.s) { it.s = s; it.svg.style.clipPath = 'inset(0 ' + ((1 - out(s)) * 100).toFixed(2) + '% 0 0)'; }
        if (s >= 1) { it.svg.style.clipPath = ''; it.done = true; }
        else if (s > 0) busy = true;
        continue;
      }
      // card rises into place while its top crosses the lower third of the screen
      if (it.q < 1) {
        it.q = Math.max(it.q, clamp((vh - r.top) / (vh * .32)));
        var e = out(it.q);
        it.el.style.opacity = e.toFixed(3);
        it.el.style.transform = it.q < 1 ? 'translateY(' + ((1 - e) * 34).toFixed(1) + 'px) scale(' + (.97 + .03 * e).toFixed(4) + ')' : '';
        if (it.q >= 1) { it.el.style.opacity = ''; it.el.style.willChange = ''; }
        else busy = true;
      }
      var start = vh * .9, end = Math.max(vh * .06, (vh - r.height) / 2);
      var sp = clamp((start - r.top) / Math.max(start - end, 1));
      if (it.hold && ((vh - r.top) / Math.max(r.height, 1) >= .5 || r.bottom <= vh)) { it.hold = false; it.el.classList.remove('hold'); }
      if (!it.go && (sp > 0 || r.bottom < vh)) { it.go = true; it.sp0 = sp; }
      if (!it.go) continue;
      // only scrolling done after the start pushes the pencil; a scene already in full view draws at its own pace
      it.tg = Math.min(1, Math.max(it.tg + dt / it.T, it.sp0 < .95 ? (sp - it.sp0) / (1 - it.sp0) : 0));
      if (r.bottom < 0) it.tg = 1;               // flicked past: finish quickly, never leave it half drawn
      it.p += (it.tg - it.p) * (1 - Math.exp(-dt * 7));
      if (it.tg - it.p < .002) it.p = it.tg;
      var p = it.p;
      for (var j = 0; j < it.paths.length; j++) {
        var o = it.paths[j], x = clamp((p - o.a) / o.w);
        if (x === o.s) continue;
        o.s = x;
        var st = o.el.style;
        st.strokeDashoffset = (1 - ease(x)).toFixed(4);
        st.fillOpacity = (o.fo * clamp((x - .7) / .3)).toFixed(3);
      }
      for (var m = 0; m < it.pops.length; m++) {
        var po = it.pops[m];
        if (!po.on && p >= po.a) { po.on = true; po.el.classList.remove('wait'); po.el.classList.add('on'); }
      }
      if (p >= 1 && !it.hold) { finishScene(it); it.done = true; } else busy = true;
    }
    items = items.filter(function (x) { return !x.done; });
    if (!items.length) { window.removeEventListener('scroll', kick); window.removeEventListener('resize', onResize); return; }
    if (busy) kick();
    else last = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function onResize() { items.forEach(function (it) { if (it.kind === 'seam') sizeSeam(it); }); kick(); }

  if (!reduce && window.requestAnimationFrame && scenes.length) {
    var vh0 = window.innerHeight || 800, i0, it0, r0;
    var made = [];
    for (i0 = 0; i0 < scenes.length; i0++) made.push(prepScene(scenes[i0]));   // reads
    for (i0 = 0; i0 < made.length; i0++) {
      it0 = made[i0]; r0 = it0.el.getBoundingClientRect();
      if (r0.bottom <= 0) continue;              // already scrolled past: leave it complete
      if (r0.top < vh0) it0.q = 1;               // already on screen: no rise
      hideScene(it0);
      items.push(it0);
    }
    var secs = document.querySelectorAll('section');
    for (i0 = 0; i0 < secs.length; i0++) {
      if (getComputedStyle(secs[i0]).borderTopStyle !== 'dashed') continue;
      if (secs[i0].getBoundingClientRect().top < vh0 * .6) continue;
      items.push(prepSeam(secs[i0]));
    }
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    kick();
  } else {
    watch(scenes, 'play', 0.3);
  }
  watch(document.querySelectorAll('.rv'), 'in', 0.15);

  // Hold every animation of a scene (and the bird sky) while it is off screen.
  if (!reduce && 'IntersectionObserver' in window) {
    var hold = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('paused', !e.isIntersecting); });
    }, { rootMargin: '80px 0px' });
    var live = document.querySelectorAll('.scene, .sky, .lean');
    for (var h = 0; h < live.length; h++) hold.observe(live[h]);
  }

  // Remember the chosen language for the root page.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-lang]');
    if (!a) return;
    try { localStorage.setItem('mit-lang', a.getAttribute('data-lang')); } catch (err) {}
  });

  // Copy-to-clipboard buttons: <button data-copy="text">
  var btns = document.querySelectorAll('[data-copy]');
  Array.prototype.forEach.call(btns, function (btn) {
    var label = btn.textContent;
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      function done() {
        btn.textContent = btn.getAttribute('data-done') || '✓';
        setTimeout(function () { btn.textContent = label; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      }
    });
  });
})();
