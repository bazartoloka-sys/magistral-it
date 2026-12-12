/* Magistral IT — price tables in pencil. The table stays real HTML; this lays wobbly hand-drawn lines over it
   (frame, yellow header band, row and column lines). The wobble is geometry, no live filter. It runs before
   comic.js, which then draws the lines on scroll. Without JS the table keeps its plain CSS borders. */
(function () {
  var frames = document.querySelectorAll('.tframe');
  if (!frames.length || !window.getComputedStyle) return;

  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function f(n) { return Math.round(n * 10) / 10; }

  // points of one hand-drawn line; ends overshoot a little, like a pencil stroke past the corner
  function pts(r, x1, y1, x2, y2, over) {
    var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
    var o1 = over * (.4 + r() * .8), o2 = over * (.4 + r() * .8);
    x1 -= ux * o1; y1 -= uy * o1; len += o1 + o2;
    var n = Math.max(2, Math.round(len / 20)), ph = r() * 6, fr = 1.4 + r() * 1.2, amp = 1 + r() * .9, bow = (r() - .5) * 4, out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, w = Math.sin(t * Math.PI * fr + ph) * amp + Math.sin(t * Math.PI) * bow + (i && i < n ? (r() - .5) * .9 : 0);
      out.push([x1 + ux * len * t - uy * w, y1 + uy * len * t + ux * w]);
    }
    return out;
  }
  function path(list, close) {
    var d = '';
    for (var i = 0; i < list.length; i++) d += (i ? 'L' : 'M') + f(list[i][0]) + ' ' + f(list[i][1]);
    return d + (close ? 'Z' : '');
  }

  function draw(fr) {
    var tb = fr.querySelector('table'), svg = fr.querySelector('svg.tdraw');
    if (!tb || !svg) return;
    var b = fr.getBoundingClientRect(), W = Math.round(b.width), H = Math.round(b.height);
    if (!W || !H || (W === fr._w && H === fr._h)) return;
    fr._w = W; fr._h = H;
    var r = rng(7919), p = svg.querySelectorAll('path'), rows = tb.rows, i, d;
    var x0 = 1.5, y0 = 1.5, x1 = W - 1.5, y1 = H - 1.5;
    function rel(el) { var q = el.getBoundingClientRect(); return { l: q.left - b.left, r: q.right - b.left, t: q.top - b.top, b: q.bottom - b.top }; }
    // frame: four strokes, drawn round the table
    d = path(pts(r, x0, y0, x1, y0, 5)) + path(pts(r, x1, y0, x1, y1, 5)) + path(pts(r, x1, y1, x0, y1, 5)) + path(pts(r, x0, y1, x0, y0, 5));
    p[1].setAttribute('d', d);
    var hb = rel(rows[0]).b;
    // yellow marker band under the header row
    var band = pts(r, x0 + 4, y0 + 4, x1 - 4, y0 + 3, 0).concat(pts(r, x1 - 3, y0 + 4, x1 - 5, hb - 3, 0),
               pts(r, x1 - 5, hb - 3, x0 + 5, hb - 4, 0), pts(r, x0 + 4, hb - 4, x0 + 4, y0 + 4, 0));
    p[0].setAttribute('d', path(band, true));
    p[2].setAttribute('d', path(pts(r, x0, hb, x1, hb, 3)));
    // column lines from the header cells, row lines between body rows
    d = '';
    var hc = rows[0].cells;
    for (i = 1; i < hc.length; i++) { var cx = rel(hc[i]).l; d += path(pts(r, cx, y0, cx, y1, 2)); }
    p[3].setAttribute('d', d || 'M0 0');
    d = '';
    for (i = 1; i < rows.length - 1; i++) { var ry = rel(rows[i]).b; d += path(pts(r, x0, ry, x1, ry, 3)); }
    p[4].setAttribute('d', d || 'M0 0');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  }

  for (var k = 0; k < frames.length; k++) { frames[k].classList.add('drawn'); draw(frames[k]); }
  function redo() { for (var j = 0; j < frames.length; j++) draw(frames[j]); }
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(redo);
    for (var m = 0; m < frames.length; m++) ro.observe(frames[m]);
  } else {
    window.addEventListener('resize', redo, { passive: true });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(redo);
})();
