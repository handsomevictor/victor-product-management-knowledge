/* 互动图的公共工具。公式 tex`…` 在 build 时已经渲染好，这里只取用。 */
(function () {
  "use strict";
  window.KX = {};
  window.Widgets = {};
  window.tex = (s) => window.KX[s.raw[0]] || s.raw[0];
  const NS = "http://www.w3.org/2000/svg";
  const f = (x, d = 2) => (Object.is(+x.toFixed(d), -0) ? 0 : +x.toFixed(d)).toFixed(d).replace("-", "−");
  const K = (window.Kit = {
    f,
    num: (x, d) => `<span class="num">${f(x, d)}</span>`,
    /* 整个式子都用数学字体，例如 eq(`${tex`w`} = 0.60`) */
    eq: (h) => `<span class="num">${h}</span>`,
    reduced: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; },
    s(parent, tag, at, txt) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (txt !== undefined) e.textContent = txt; if (parent) parent.appendChild(e); return e; },
    set(e, at) { for (const k in at) e.setAttribute(k, at[k]); return e; },
    /* SVG 里的数学式：字母用斜体，数字和符号用正体，_{…} 和 ^{…} 是下标和上标，\eta 这类名字换成希腊字母，\mathbf{a} 是粗体（向量），\hat{y} 是带帽子的字母，\bar{X} 是带横线的字母，\mathbb{E} 是期望 */
    math(parent, x, y, src, at = {}) {
      const t = K.s(parent, "text", Object.assign({ x, y, "text-anchor": "middle" }, at)); K.mathIn(t, src); return t;
    },
    mathIn(t, src) {
      t.textContent = ""; const G = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", eta: "η", theta: "θ", lambda: "λ", mu: "μ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "ϕ", omega: "ω", Delta: "Δ", Sigma: "Σ", nabla: "∇", partial: "∂", approx: "≈", cdot: "·", times: "×", le: "≤", ge: "≥", ne: "≠", to: "→", sqrt: "√", sum: "∑", infty: "∞", mid: "|", top: "⊤" };
      const put = (s, lv) => {
        const re = /\\(hat|bar)\{(\w)\}|\\mathbf\{([^}]*)\}|\\mathbb\{([A-Z])\}|\\([a-zA-Z]+)|([_^])(\{[^}]*\}|.)|([a-zA-Z])|([^a-zA-Z_^\\]+)/g; let m;
        while ((m = re.exec(s))) {
          const [, acc, letter, bold, bb, name, pos, small, it, rest] = m;
          if (acc) { const up = /[A-Z]/.test(letter) ? 0.23 : 0.02; K.s(t, "tspan", { class: "mi" }, letter); K.s(t, "tspan", { class: "mr", dx: up > 0.1 ? "-0.58em" : "-0.49em", dy: -up + "em" }, acc === "hat" ? "\u02c6" : "\u02c9"); K.s(t, "tspan", { dx: "0.04em", dy: up + "em" }, "\u200b"); }
          else if (bold) K.s(t, "tspan", { class: "mb" }, bold);
          else if (bb) K.s(t, "tspan", { class: "bb" }, bb);
          else if (pos) { const up = pos === "^", g = K.s(t, "tspan", { dy: up ? "-0.42em" : "0.28em", "font-size": "0.72em" }); const old = t; t = g; put(small.replace(/^\{|\}$/g, ""), 1); t = old; K.s(t, "tspan", { dy: up ? "0.30em" : "-0.20em" }, "\u200b"); }
          else { const c = name ? G[name] || name : it || rest.replace(/-/g, "−"); K.s(t, "tspan", { class: it || (name && /^[α-ωϵϕ]$/.test(c)) ? "mi" : "mr" }, c); }
        }
      };
      put(src, 0); return t;
    },
    /* 中文和数学式写在同一个标注里，数学式放在 $ 中间：K.mix(t, "坏零件 $10$ 个")。t 是已有的 text，可以反复改写 */
    mix(t, src) {
      t.textContent = ""; let first = true;
      src.split("$").forEach((s, i) => { s = s.trim(); if (!s) return; const e = K.s(t, "tspan", {}); if (i % 2) K.mathIn(e, s); else e.textContent = s; if (!first && !/^[，。：；、）]/.test(s)) (e.firstElementChild || e).setAttribute("dx", "0.25em"); first = false; });
      return t;
    },
    /* 坐标图：数据坐标 → 画布坐标。窄屏时画布变小，所以文字大小不变 */
    plot(host, o) {
      const svg = K.s(host, "svg", { class: "plot", viewBox: `0 0 ${o.W} ${o.H}`, role: "img", "aria-label": o.label });
      const p = Object.assign({ l: 40, r: 14, t: 14, b: 34 }, o.pad), [x0, x1] = o.x, [y0, y1] = o.y;
      const X = (v) => p.l + ((v - x0) / (x1 - x0)) * (o.W - p.l - p.r), Y = (v) => o.H - p.b - ((v - y0) / (y1 - y0)) * (o.H - p.t - p.b);
      const id = "clip" + Math.random().toString(36).slice(2), cp = K.s(K.s(svg, "defs", {}), "clipPath", { id });
      K.s(cp, "rect", { x: p.l, y: p.t, width: o.W - p.l - p.r, height: o.H - p.t - p.b });
      const g = K.s(svg, "g", {});
      (o.xt || []).forEach((v) => { K.s(g, "line", { class: "gr", x1: X(v), x2: X(v), y1: p.t, y2: o.H - p.b }); K.s(g, "text", { class: "tick mr", x: X(v), y: o.H - p.b + 17, "text-anchor": "middle" }, String(v).replace("-", "−")); });
      (o.yt || []).forEach((v) => { K.s(g, "line", { class: "gr", x1: p.l, x2: o.W - p.r, y1: Y(v), y2: Y(v) }); K.s(g, "text", { class: "tick mr", x: p.l - 7, y: Y(v) + 4.5, "text-anchor": "end" }, String(v).replace("-", "−")); });
      K.s(g, "path", { class: "ax", fill: "none", d: `M${p.l},${p.t}V${o.H - p.b}H${o.W - p.r}` });
      return { svg, X, Y, ix: (px) => x0 + ((px - p.l) / (o.W - p.l - p.r)) * (x1 - x0), iy: (py) => y0 + ((o.H - p.b - py) / (o.H - p.t - p.b)) * (y1 - y0), clip: K.s(svg, "g", { "clip-path": `url(#${id})` }), top: K.s(svg, "g", {}) };
    },
    path: (pts) => "M" + pts.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2)).join("L"),
    /* 箭头：从 a 到 b，太短时只画线 */
    arrow(e, ax, ay, bx, by, w = 9) {
      const dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy); if (n < 0.5) { e.setAttribute("d", ""); return; }
      const ux = dx / n, uy = dy / n, h = Math.min(w, n * 0.6), cx = bx - ux * h, cy = by - uy * h, k = h * 0.5;
      e.setAttribute("d", `M${ax},${ay}L${cx},${cy}M${bx},${by}L${cx - uy * k},${cy + ux * k}L${cx + uy * k},${cy - ux * k}Z`);
    },
    /* 只有把手拦截触摸，图的其余部分照常滚动页面 */
    drag(svg, h, move) {
      h.style.touchAction = "none"; h.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
      h.addEventListener("pointerdown", (e) => {
        e.preventDefault(); h.setPointerCapture(e.pointerId);
        const mv = (v) => { const m = svg.getScreenCTM(); if (!m) return; const q = new DOMPoint(v.clientX, v.clientY).matrixTransform(m.inverse()); move(q.x, q.y); };
        const up = () => { h.removeEventListener("pointermove", mv); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); };
        h.addEventListener("pointermove", mv); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
      });
    },
    slider(host, name, min, max, step, val, d, on) {
      const l = K.el("label", "sl", `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}"><output class="num">${f(val, d)}</output>`), i = l.querySelector("input"), o = l.querySelector("output");
      i.addEventListener("input", () => { o.textContent = f(+i.value, d); on(+i.value); }); host.appendChild(l);
      return (v) => { i.value = v; o.textContent = f(v, d); };
    },
    button(host, html, on, primary) { const b = K.el("button", "btn" + (primary ? " primary" : ""), html); b.type = "button"; b.addEventListener("click", on); host.appendChild(b); return b; },
    /* 去掉末尾 0 的数字；负数加括号，用在乘号后面 */
    short: (x, d = 2) => String(+(+x).toFixed(d)).replace(/^-0$/, "0").replace("-", "−"),
    paren: (x, d = 2) => { const t = K.short(x, d); return t[0] === "−" ? `(${t})` : t; },
    /* “选一种状态”的按钮：高亮跟着现在的状态走。on 是每个按钮现在是不是选中 */
    mark(buttons, on) { buttons.forEach((b, i) => b.classList.toggle("primary", !!on[i])); },
    /* 空心的把手：看得见下面的箭头尖 */
    ring(parent, color, r = 10.5) { const h = K.s(parent, "g", { class: "handle" }); K.s(h, "circle", { r: 20, fill: "transparent" }); K.s(h, "circle", { r, fill: color, "fill-opacity": 0.16, stroke: color, "stroke-width": 1.8 }); return h; },
    /* 带圆括号的矩阵，左上角在 (x, y)。返回每个格子的 text，形状和 Q 相同 */
    matrix(parent, x, y, Q, { cw = 38, rh = 34, size = 18, d = 2 } = {}) {
      const w = Q[0].length * cw, h = Q.length * rh;
      K.s(parent, "path", { d: `M${x - 1},${y + 1}q-10,${h / 2 - 1} 0,${h - 2}M${x + w + 1},${y + 1}q10,${h / 2 - 1} 0,${h - 2}`, fill: "none", stroke: "var(--text-2)", "stroke-width": 1.7 });
      return Q.map((r, i) => r.map((v, j) => K.s(parent, "text", { class: "mr", x: x + (j + 0.5) * cw, y: y + (i + 0.5) * rh + size / 3, "text-anchor": "middle", style: `font-size:${size}px` }, typeof v === "number" ? K.short(v, d) : v)));
    },
    /* 给名字找位置：试每个候选位置，选代价最小的。碰到别的名字（taken）或跑出边界（[左, 上, 右, 下]）最贵，压住线段（segs）次之。
       候选位置是 [点 x, 点 y, 方向 x, 方向 y, 空隙]。用法见 src/widgets/vec-gap.js */
    place(t, cand, taken, segs, [L, T, R, B]) {
      K.set(t, { x: 0, y: 0 }); const q = t.getBBox(); let low = Infinity, best;
      cand.forEach(([px, py, ux, uy, gap], i) => {
        const e = gap + (Math.abs(ux) * q.width) / 2 + Math.abs(uy) * 6, x = px + ux * e - q.x - q.width / 2, y = py + uy * e + 5;
        const r = [x + q.x - 1, y + q.y - 1, x + q.x + q.width + 1, y + q.y + q.height + 1]; let c = i * 0.5;
        if (r[0] < L || r[1] < T || r[2] > R || r[3] > B) c += 4000;
        taken.forEach((o) => { if (r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]) c += 3000; });
        segs.forEach(([ax, ay, bx, by]) => { const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 3)); for (let k = 0; k <= m; k++) { const sx = ax + ((bx - ax) * k) / m, sy = ay + ((by - ay) * k) / m; if (sx > r[0] - 3 && sx < r[2] + 3 && sy > y - 14 && sy < y + 4) c += k > m - 5 ? 40 : 6; } });
        if (c < low) { low = c; best = [x, y, r]; }
      });
      K.set(t, { x: best[0], y: best[1] }); taken.push(best[2]);
    },
    /* 线段旁边的候选位置：先试 side（1 或 -1）这一侧的中点 */
    beside([ax, ay], [bx, by], side = 1) { const m = Math.hypot(bx - ax, by - ay) || 1, u = (by - ay) / m, v = -(bx - ax) / m; return [6, 14, 24, 36].flatMap((g) => [side, -side].flatMap((k) => [0.5, 0.38, 0.62, 0.25, 0.75, 0.1, 0.9].map((t) => [ax + (bx - ax) * t, ay + (by - ay) * t, k * u, k * v, g]))); },
    /* 自动播放：step 返回 false 时停止；图离开页面时也停止 */
    player(btn, root, ms, step) {
      let id = 0; const stop = () => { clearInterval(id); id = 0; btn.textContent = "自动播放"; };
      btn.addEventListener("click", () => { if (id) return stop(); btn.style.minWidth = btn.offsetWidth + "px"; /* 文字变短时按钮不变窄，下面的内容就不会跳 */ btn.textContent = "暂停"; if (step() === false) return stop(); id = setInterval(() => { if (!root.isConnected || step() === false) stop(); }, ms); });
      return stop;
    },
  });
})();
