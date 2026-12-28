(function () {
  "use strict";
  const $ = (q, r = document) => Array.from(r.querySelectorAll(q)), root = document.documentElement;
  /* 同一个域名下可能有几个网站，所以名字前面加上网站名 */
  const NS = root.dataset.site + ":";
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(NS + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(NS + k, typeof v === "string" ? v : JSON.stringify(v)); } catch (e) { /* 不能保存时只影响这一次 */ } } };

  document.getElementById("theme").addEventListener("click", () => { const t = root.dataset.theme === "dark" ? "light" : "dark"; root.dataset.theme = t; store.set("theme", t); });
  const side = $(".sidebar")[0], narrow = window.matchMedia("(max-width: 960px)");
  document.getElementById("menu").addEventListener("click", () => { if (narrow.matches) side.classList.toggle("open"); else document.body.classList.toggle("sb-hidden"); });
  side.addEventListener("click", (e) => { if (e.target.closest("a")) side.classList.remove("open"); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".sidebar, #menu")) side.classList.remove("open"); });

  /* 学完的标记只存在读者自己的浏览器里 */
  let done = store.get("done", {});
  const paint = () => { $("[data-ch]").forEach((d) => d.classList.toggle("done", !!done[d.dataset.ch])); $("[data-done]").forEach((c) => { c.checked = !!done[c.dataset.done]; c.closest(".sec-done").classList.toggle("checked", c.checked); }); };
  $("[data-done]").forEach((c) => c.addEventListener("change", () => { done = store.get("done", {}); if (c.checked) done[c.dataset.done] = 1; else delete done[c.dataset.done]; store.set("done", done); paint(); }));
  paint();

  /* 左侧目录跟着正文走 */
  const links = $(".toc-tree a"), heads = links.map((a) => document.getElementById(a.hash.slice(1)));
  if (heads.length) {
    let tick = 0;
    const mark = () => { tick = 0; let k = 0; heads.forEach((h, i) => { if (h.getBoundingClientRect().top < 140) k = i; }); links.forEach((a, i) => a.classList.toggle("active", i === k)); };
    window.addEventListener("scroll", () => { if (!tick) tick = requestAnimationFrame(mark); }, { passive: true }); mark();
  }

  $(".copy").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.nextElementSibling.textContent); b.textContent = "已复制"; } catch (e) { b.textContent = "请手动复制"; }
    setTimeout(() => { b.textContent = "复制代码"; }, 1600);
  }));

  /* 太宽的行内公式可以左右滑动，右边渐隐表示后面还有内容 */
  const wide = () => $(".content p .katex, .content li .katex, .content .box-title .katex, .content header .katex").forEach((k) => {
    if (k.closest(".katex-display, .table-wrap")) return;
    k.classList.remove("wide-math"); const box = k.parentElement.closest("p, li, div, header"); if (!box || !box.clientWidth || k.getBoundingClientRect().width <= box.clientWidth + 1) return;
    k.classList.add("wide-math"); const end = () => k.classList.toggle("at-end", k.scrollLeft + k.clientWidth >= k.scrollWidth - 2); k.onscroll = end; end();
  });
  const block = () => $(".katex-display").forEach((k) => { const end = () => k.classList.toggle("more", k.scrollLeft + k.clientWidth < k.scrollWidth - 2); k.onscroll = end; end(); });
  document.addEventListener("toggle", () => setTimeout(() => { wide(); block(); }, 50), true);
  document.fonts.ready.then(() => { wide(); block(); });

  /* 互动图滚动到附近时才画；屏幕在宽窄之间变化时重画 */
  const isNarrow = (b) => b.clientWidth < 560;
  const draw = (fig) => {
    const b = $(".w-body", fig)[0], n = isNarrow(b); fig.dataset.narrow = n; b.innerHTML = "";
    try { window.Widgets[fig.dataset.widget](b, n); fig.dataset.ready = "1"; } catch (e) { b.textContent = "这张图没有画出来。正文里有同样的数字。"; console.error(e); }
  };
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); draw(e.target); } }), { rootMargin: "500px 0px" });
  $("[data-widget]").forEach((w) => io.observe(w));
  let rs = 0;
  window.addEventListener("resize", () => { clearTimeout(rs); rs = setTimeout(() => { wide(); block(); $("[data-widget][data-ready]").forEach((w) => { if (String(isNarrow($(".w-body", w)[0])) !== w.dataset.narrow) draw(w); }); }, 150); });
})();
