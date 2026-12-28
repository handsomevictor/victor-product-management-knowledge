/* 默认是深色（写在 <html data-theme="dark"> 里）。读者选过浅色时，在页面画出来之前换过去，避免闪一下。 */
(function () {
  let t = null;
  try { t = localStorage.getItem(document.documentElement.dataset.site + ":theme"); } catch (e) { /* 浏览器禁止存储时用深色 */ }
  if (t === "dark" || t === "light") document.documentElement.dataset.theme = t;
})();
