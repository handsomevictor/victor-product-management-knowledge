// 把 content/ 里的 Markdown 变成 site/ 里的静态 HTML。公式在这里渲染完成，浏览器不渲染公式。
// 用法：node tools/build.mjs
//       SITE_DIR=tmp/one/site node tools/build.mjs --only A1   只生成一页
//       STATUS_FILE=文件.json node tools/build.mjs             指纹不在这个文件里的页面，显示“草稿”
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import katex from "katex";
import MarkdownIt from "markdown-it";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STATUS = process.env.STATUS_FILE ? JSON.parse(fs.readFileSync(process.env.STATUS_FILE, "utf8")) : null;
const OUT = path.resolve(ROOT, process.env.SITE_DIR || "site");
/* build 会先清空这个文件夹，所以只允许 site/ 和 tmp/ 里面的文件夹 */
if (OUT !== path.join(ROOT, "site") && !OUT.startsWith(path.join(ROOT, "tmp") + path.sep)) { console.error(`SITE_DIR 只能在 tmp/ 里：${OUT}`); process.exit(1); }
const only = process.argv.indexOf("--only"), ONLY = only > 0 ? process.argv[only + 1].split(",") : null;
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const has = (p) => fs.existsSync(path.join(ROOT, p));
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const errors = [];
let where = "";
const fail = (m) => errors.push(`${where}: ${m}`);

/* ---------- 公式 ---------- */
function math(tex, display) {
  try { return katex.renderToString(tex.trim(), { displayMode: display, throwOnError: true, strict: "error", output: "htmlAndMathml" }); }
  catch (e) { fail(`公式有错 ${tex.slice(0, 60)} — ${e.message.slice(0, 120)}`); return esc(tex); }
}
const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
md.renderer.rules.link_open = (t, i, o, e, self) => {
  if (/^https?:/.test(t[i].attrGet("href"))) { t[i].attrSet("target", "_blank"); t[i].attrSet("rel", "noopener noreferrer"); }
  return self.renderToken(t, i, o);
};
/* 每一格都很短（数字、短公式）的表：列可以更窄，手机上不用左右滑动 */
md.renderer.rules.table_open = (tk, i) => { let n = 0; for (let j = i + 1; tk[j].type !== "table_close"; j++) if (tk[j].type === "inline") n = Math.max(n, tk[j].content.replaceAll("{wbr}", "").replace(/\\[a-zA-Z]+/g, "x").replace(/[\\{}$*_^]|\]\([^)]*\)/g, "").length); return `<div class="table-wrap"><table${n <= 14 ? ' class="short"' : ""}>`; };
md.renderer.rules.table_close = () => "</table></div>";
/* 先把公式换成占位符，再交给 Markdown，最后换回来 */
function text(src, inline) {
  const keep = [], hold = (h) => `\ue000${keep.push(h) - 1}\ue001`;
  const s = src.replace(/(`[^`\n]+`)|\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (m, code, d, i) => code ? m : hold(math(d ?? i, d !== undefined)));
  if (/(^|[^\\])\$/.test(s.replace(/`[^`]*`/g, ""))) fail(`有落单的 $：${s.match(/.{0,20}\$.{0,20}/)[0]}`);
  /* {wbr}：长的词可以在这里换行。直接写看不见的字符，复制文字时会带上它 */
  if (/[\u00ad\u200b-\u200f\u2060\ufeff]/.test(s)) fail("有看不见的字符，换行的位置请写 {wbr}");
  const h = (inline ? md.renderInline(s) : md.render(s)).replaceAll("{wbr}", "<wbr>");
  /* 紧跟公式的标点放进公式的最后一段，前面的括号放进第一段，这样换行时不会分开 */
  return h.replace(/([（“]?)\ue000(\d+)\ue001([，。；：、？！）”]*)/g, (m, open, k, end) => {
    let f = keep[+k]; const tail = "</span></span></span>", p = (t) => `<span class="pt">${t}</span>`;
    if (f.startsWith('<span class="katex-display"') || !f.endsWith(tail)) return open + f + end;
    if (open) f = f.replace('<span class="katex-base">', (b) => b + p(open));
    return end ? f.slice(0, -tail.length) + p(end) + tail : f;
  });
}

/* ---------- 代码和输出 ---------- */
const SQL = /\b(select|from|where|group by|order by|having|limit|join|left|right|full|inner|cross|lateral|on|using|as|with|recursive|and|or|not|in|is|null|case|when|then|else|end|distinct|over|partition by|rows|between|union|all|filter|interval|date|cast|values|exists|asc|desc|nulls|last|first)\b/i;
const KW = /\b(def|return|for|in|if|elif|else|while|import|from|as|class|with|not|and|or|None|True|False|lambda|assert|break|continue|yield|try|except|raise)\b/;
function highlight(src, sql) {
  if (sql) return src.split(/(--[^\n]*|'(?:[^']|'')*')/).map((s, i) => (i % 2 ? `<span class="${s[0] === "-" ? "c-com" : "c-str"}">${esc(s)}</span>` : esc(s).split(new RegExp(SQL.source, "gi")).map((t, j) => (j % 2 ? `<span class="c-kw">${t}</span>` : t)).join(""))).join("");
  return src.split(/("""[\s\S]*?"""|f?"(?:[^"\\\n]|\\.)*"|f?'(?:[^'\\\n]|\\.)*'|#[^\n]*)/).map((s, i) => {
    if (i % 2) return `<span class="${s[0] === "#" ? "c-com" : "c-str"}">${esc(s)}</span>`;
    return esc(s).split(new RegExp(KW.source, "g")).map((t, j) => (j % 2 ? `<span class="c-kw">${t}</span>` : t)).join("");
  }).join("");
}
function codeBlock(file, title) {
  if (!has(file)) { fail(`找不到代码 ${file}`); return ""; }
  const src = read(file), rec = file.replace(/\.(py|sql)$/, ".out.json"), exp = file.replace(/\.(py|sql)$/, ".expected.txt");
  let label, out, note = "";
  if (has(rec)) {
    const r = JSON.parse(read(rec));
    if (r.sha256 !== crypto.createHash("sha256").update(src).digest("hex")) fail(`${file} 改动后没有重新运行`);
    label = "已验证输出"; out = r.stdout;
    note = `运行环境：${esc(r.env)}。运行日期：${esc(r.date)}。`;
  } else if (has(exp)) { label = "预期输出（尚未运行）"; out = read(exp); note = "这段输出是预期的结果，不是真实运行的结果。"; }
  else { fail(`${file} 没有输出记录`); return ""; }
  return `<details class="code-box"><summary>${text(title || "代码", true)}<span class="code-path">${esc(file)}</span></summary>
<div class="code-wrap"><button class="btn copy" type="button">复制代码</button><pre><code>${highlight(src.trimEnd(), file.endsWith(".sql"))}</code></pre></div>
<div class="out"><p class="out-label ${has(rec) ? "ok" : "todo"}">${label}</p><pre><code>${esc(out.trimEnd())}</code></pre><p class="out-note">${note}</p></div></details>`;
}

/* ---------- 页面里的方框：::: 种类 参数 | 标题 …… ::: ---------- */
const BOX = { definition: "定义", example: "例子", result: "结论", misconception: "误解", note: "说明", table: "表" };
function caption(body, what) {
  const a = body.match(/讲什么[：:]([\s\S]*?)(?=\n为什么[：:]|$)/), b = body.match(/为什么[：:]([\s\S]*)$/);
  if (!a || !b) { fail(`${what} 缺少“讲什么”或“为什么”`); return ""; }
  return `<div class="cap"><p><b>这${what.startsWith("图") ? "张图" : "张表"}讲什么：</b>${text(a[1].trim(), true)}</p><p><b>为什么是这样：</b>${text(b[1].trim(), true)}</p></div>`;
}
function container(head, body, ctx) {
  const [left, title = ""] = head.split("|").map((s) => s.trim()), [kind, ...args] = left.split(/\s+/);
  const t = title ? text(title, true) : "";
  if (kind === "widget") {
    const [name, h = "420"] = args;
    if (!has(`src/widgets/${name}.js`)) fail(`找不到互动图 ${name}`);
    ctx.widgets.push(name);
    return `<figure class="widget" id="fig-${name}" data-widget="${name}"><div class="w-head"><span class="w-title">${t}</span><span class="w-kind">互动图</span></div><div class="w-body" style="min-height:${+h}px"><p class="w-wait">这张图需要 JavaScript。没有它也可以继续读：正文里有同样的数字。</p></div><figcaption>${caption(body, `图 ${name}`)}</figcaption></figure>`;
  }
  if (kind === "table") {
    const cut = body.search(/^讲什么[：:]/m); if (cut < 0) { fail(`表“${title}”缺少说明`); return ""; }
    return `<div class="fig-table"><p class="tb-title">${t}</p>${blocks(body.slice(0, cut), ctx)}${caption(body.slice(cut), `表 ${title}`)}</div>`;
  }
  if (kind === "derive") {
    const st = body.split(/^@ /m); const pre = st.shift().trim();
    if (!st.length) fail(`推导“${title}”没有编号的步骤（每一步以 @ 开头）`);
    return `<div class="derive"><div class="box-title"><span>${t}</span></div>${pre ? blocks(pre, ctx) : ""}<ol>${st.map((s) => { const i = s.indexOf("\n"); return `<li><p class="why">${text(s.slice(0, i), true)}</p>${blocks(s.slice(i + 1), ctx)}</li>`; }).join("")}</ol></div>`;
  }
  if (kind === "exercise") { ctx.ex++; return `<section class="exercise"><header><span class="ex-no">习题 ${ctx.ex}</span><span>${t}</span></header><div class="ex-body">${blocks(body, ctx)}</div></section>`; }
  if (kind === "solution") return `<details class="solution"><summary>看解答</summary>${blocks(body, ctx)}</details>`;
  if (kind === "code") return codeBlock(args[0], title);
  if (!BOX[kind]) { fail(`不认识的方框 ${kind}`); return ""; }
  return `<div class="box ${kind}"><div class="box-title"><span class="kind">${BOX[kind]}</span><span>${t}</span></div>${blocks(body, ctx)}</div>`;
}
function blocks(src, ctx) {
  const L = src.split("\n"); let out = "", buf = [], i = 0;
  const flush = () => { if (buf.join("").trim()) out += text(buf.join("\n")); buf = []; };
  while (i < L.length) {
    const m = L[i].match(/^(:{3,})\s*(\S.*)$/);
    if (!m) { buf.push(L[i++]); continue; }
    flush(); const close = new RegExp(`^${m[1]}\\s*$`); let j = i + 1;
    while (j < L.length && !close.test(L[j])) j++;
    if (j === L.length) fail(`方框没有结束：${m[2]}`);
    out += container(m[2], L.slice(i + 1, j).join("\n"), ctx); i = j + 1;
  }
  flush(); return out;
}

/* ---------- 目录 ---------- */
const outline = JSON.parse(read("content/outline.json"));
const LEVEL = { 1: "概览", 2: "标准", 3: "深", case: "案例", practice: "练习" };
const NOTICE = '<p class="notice">本课程的例子公司是虚构的。例子里的客户、价格和其他数字也都是虚构的。引用的真实事实会写明来源。</p>';
const all = outline.parts.flatMap((p) => p.groups.flatMap((g) => g.chapters.map((c) => Object.assign(c, { part: p }))));
for (const c of all) {
  c.titleHtml = text(c.title, true);
  if (!c.slug || (ONLY && !ONLY.includes(c.id))) continue;
  where = c.id; c.file = `content/part-${c.part.id}/${c.slug}.md`;
  if (!has(c.file)) { if (ONLY) fail(`找不到 ${c.file}`); continue; }
  c.src = read(c.file);
  const deps = [...c.src.matchAll(/^:{3,}\s*(widget|code)\s+(\S+)/gm)].flatMap((m) => (m[1] === "widget" ? [`src/widgets/${m[2]}.js`] : [m[2], m[2].replace(/\.(py|sql)$/, ".out.json")]));
  c.hash = sha([c.src, ...deps.filter(has).map(read)].join("\0"));
  c.draft = !!STATUS && STATUS[c.id]?.hash !== c.hash;
  c.live = true;
}
const live = all.filter((c) => c.slug && c.live);

/* ---------- 页面外壳 ---------- */
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'";
const FONTS = ["KaTeX_Main-Regular", "KaTeX_Math-Italic", "KaTeX_Main-Bold", "KaTeX_Size1-Regular", "KaTeX_Size2-Regular"];
function sidebar(up, cur, toc) {
  return `<nav class="sidebar" aria-label="目录"><div class="sb-inner"><a class="sb-home${cur ? "" : " current"}" href="${up}index.html">主页</a>${outline.parts.map((p) => {
    const cs = p.groups.flatMap((g) => g.chapters), open = cur && cur.part === p;
    return `<details class="sb-mod"${open ? " open" : ""}><summary><span class="code">${p.id}</span><span>${esc(p.title)}</span></summary>${cs.map((c) => {
      const n = `<span class="no">${c.id}</span><span class="t">${c.titleHtml}</span>`;
      if (!c.slug || !c.live) return `<span class="pending">${n}</span>`;
      const me = c === cur;
      return `<a href="${up}chapters/${c.slug}.html"${me ? ' class="current" aria-current="page"' : ""}><span class="dot" data-ch="${c.id}"></span>${n}</a>${me ? `<ul class="toc-tree">${toc.map((h) => `<li><a href="#${h.id}">${h.html}</a></li>`).join("")}</ul>` : ""}`;
    }).join("") || '<span class="pending">还没有写</span>'}</details>`;
  }).join("")}</div></nav>`;
}
function shell({ title, up, body, side, scripts = [] }) {
  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="dark" data-site="pm">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
${FONTS.map((f) => `<link rel="preload" href="${up}assets/katex/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join("\n")}
<link rel="icon" href="${up}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}assets/katex/katex.css">
<link rel="stylesheet" href="${up}assets/style.css">
<script src="${up}assets/theme.js"></script>
${["kit", ...scripts.map((s) => "widgets/" + s), "app"].map((s) => `<script src="${up}assets/${s}.js" defer></script>`).join("\n")}
</head>
<body>
<header class="topbar"><button class="icon-btn" id="menu" type="button" aria-label="打开或关闭目录"><svg viewBox="0 0 18 18" width="18" height="18"><path d="M2 4.5h14M2 9h14M2 13.5h14" stroke="currentColor" stroke-width="1.6"/></svg></button><a class="brand" href="${up}index.html">${esc(outline.site)}</a><span class="spacer"></span><button class="icon-btn" id="theme" type="button" aria-label="切换浅色或深色"><svg viewBox="0 0 18 18" width="18" height="18"><circle cx="9" cy="9" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 2.5a6.5 6.5 0 0 1 0 13z" fill="currentColor"/></svg></button></header>
<div class="layout">${side}<main><article class="content">${body}</article></main></div>
</body>
</html>
`;
}
const plain = (h) => h.replace(/<annotation[\s\S]*?<\/annotation>/g, "").replace(/<[^>]+>/g, "");

/* ---------- 输出 ---------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "chapters"), { recursive: true });
fs.mkdirSync(path.join(OUT, "assets/widgets"), { recursive: true });
fs.mkdirSync(path.join(OUT, "assets/katex/fonts"), { recursive: true });
const KD = path.join(ROOT, "node_modules/katex/dist");
for (const f of fs.readdirSync(path.join(KD, "fonts"))) if (f.endsWith(".woff2")) fs.copyFileSync(path.join(KD, "fonts", f), path.join(OUT, "assets/katex/fonts", f));
fs.writeFileSync(path.join(OUT, "assets/katex/katex.css"), fs.readFileSync(path.join(KD, "katex.min.css"), "utf8").replace(/,url\([^)]*\.(woff|ttf)\) format\("(woff|truetype)"\)/g, ""));
fs.copyFileSync(path.join(ROOT, "node_modules/katex/LICENSE"), path.join(OUT, "assets/katex/LICENSE"));
for (const f of ["style.css", "app.js", "theme.js", "kit.js", "icon.svg"]) fs.copyFileSync(path.join(ROOT, "src", f), path.join(OUT, "assets", f));
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");
fs.copyFileSync(path.join(ROOT, "LICENSE"), path.join(OUT, "LICENSE.txt"));
fs.copyFileSync(path.join(ROOT, "LICENSE-CONTENT.txt"), path.join(OUT, "LICENSE-CONTENT.txt"));

const used = new Set();
live.forEach((c, k) => {
  where = c.id; const ctx = { widgets: [], ex: 0 }, toc = [];
  let body = blocks(c.src, ctx);
  const star = body.replace(/<(pre|code|annotation|script)\b[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "").match(/.{0,20}\*\*.{0,20}/); if (star) fail(`** 没有变成粗体：${star[0]}`);
  body = body.replace(/<h2>([\s\S]*?)<\/h2>/g, (m, h) => { const id = `s${toc.length + 1}`; toc.push({ id, html: h }); return `<h2 id="${id}">${h}</h2>`; });
  body = body.replace(/<td>([−+\d., ，]+)<\/td>/g, '<td class="num">$1</td>');
  body = body.replace(/href="ch:([A-N]\d+(?:\.\d+)?)"/g, (m, id) => { const t = all.find((x) => x.id === id); if (!t) fail(`没有 chapter ${id}`); return t?.slug && t.live ? `href="${t.slug}.html"` : 'class="pending-link" title="这一页还没有写"'; });
  ctx.widgets.forEach((w) => used.add(w));
  const nb = (d) => live[k + d], pg = (x, cls, l) => (x ? `<a class="pg ${cls}" href="${x.slug}.html"><span class="pg-k">${l}</span><span class="pg-t">${x.id} ${x.titleHtml}</span></a>` : `<a class="pg ${cls}" href="../index.html"><span class="pg-k">${l}</span><span class="pg-t">主页</span></a>`);
  const head = `<div class="crumbs"><a href="../index.html">主页</a><span>Part ${c.part.id}</span><span>${esc(c.part.title)}</span>${c.level ? `<span>深度：${LEVEL[c.level]}</span>` : ""}</div>${c.draft ? '<p class="draft">草稿</p>' : ""}<h1><span class="ch-no">${c.id}</span>${c.titleHtml}</h1>`;
  const foot = `<div class="sec-done"><label><input type="checkbox" data-done="${c.id}">这一页我学完了</label></div>${NOTICE}<nav class="pager" aria-label="翻页">${pg(nb(-1), "prev", "上一页")}${pg(nb(1), "next", "下一页")}</nav>`;
  fs.writeFileSync(path.join(OUT, "chapters", `${c.slug}.html`), shell({ title: `${c.id} ${plain(c.titleHtml)} · ${outline.site}`, up: "../", side: sidebar("../", c, toc), scripts: [...new Set(ctx.widgets)], body: head + body + foot }));
});
/* 互动图里的公式 tex`…` 也在这里渲染，和脚本放在同一个文件里 */
for (const w of used) {
  where = w; const src = read(`src/widgets/${w}.js`), K = {};
  for (const m of src.matchAll(/\btex`([^`]+)`/g)) { if (m[1].includes("${")) fail("tex`…` 里不能有变量"); K[m[1]] = math(m[1], false); }
  fs.writeFileSync(path.join(OUT, "assets/widgets", `${w}.js`), `Object.assign(window.KX, ${JSON.stringify(K).replace(/</g, "\\u003c")});\n${src}`);
}
where = "主页";
const list = outline.parts.map((p) => `<section class="mod-row"><h2><span class="mod-code">Part ${p.id}</span>${esc(p.title)}</h2>${p.groups.map((g) => `${g.title ? `<h3>${esc(g.title)}</h3>` : ""}${g.chapters.length ? `<ol class="ch-list">${g.chapters.map((c) => { const n = `<span class="no">${c.id}</span><span class="t">${c.titleHtml}</span><span class="lv lv-${c.level}">${LEVEL[c.level]}</span>`; return `<li>${c.slug && c.live ? `<a href="chapters/${c.slug}.html"><span class="dot" data-ch="${c.id}"></span>${n}</a>` : `<span class="pending">${n}</span>`}</li>`; }).join("")}</ol>` : '<p class="muted">这个部分的案例还没有写。</p>'}`).join("")}</section>`).join("");
fs.writeFileSync(path.join(OUT, "index.html"), shell({ title: outline.site, up: "", side: sidebar("", null, []), body: `<div class="hero"><h1>${esc(outline.site)}</h1>${text(read("content/home.md"))}</div>${list}${NOTICE}<p class="notice">正文和图使用 <a href="LICENSE-CONTENT.txt">CC BY 4.0</a>（Creative Commons Attribution 4.0，使用时要写明来源）。代码使用 <a href="LICENSE.txt">MIT License</a>。</p>` }));

if (errors.length) { console.error(errors.map((e) => "错误 " + e).join("\n")); process.exit(1); }
console.log(`${live.length} 个 chapter，${used.size} 张互动图，0 个错误`);
for (const c of all) if (c.hash) console.log(`  ${c.id} 指纹 ${c.hash}${c.draft ? " 草稿" : ""}`);
