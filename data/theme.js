// 在样式表之前应用本机偏好，避免刷新时先闪过深色。独立于编排、账号及方案导出。
(() => {
  const key = 'wuwa-matrix-theme';
  const root = document.documentElement;
  const chrome = document.querySelector('meta[name="theme-color"]');
  let button;
  function apply(value) {
    const light = value === 'light';
    root.dataset.theme = light ? 'light' : 'dark';
    chrome.content = light ? '#e9f0f3' : '#161925';
    if (button) {
      button.title = light ? '切换至深色模式' : '切换至浅色模式';
      button.setAttribute('aria-label', button.title);
    }
  }
  let initial;
  try { initial = localStorage.getItem(key); } catch { /* 禁用存储时仍可切换 */ }
  apply(initial);
  document.addEventListener('DOMContentLoaded', () => {
    button = document.getElementById('themeToggle');
    apply(root.dataset.theme);
    button.addEventListener('click', () => {
      apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
      try { localStorage.setItem(key, root.dataset.theme); } catch { /* 仅当前标签页生效 */ }
    });
  }, {once:true});
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
})();
