export const THEME_STORAGE_KEY = 'andy-color-scheme'
export const LANG_STORAGE_KEY = 'andy-lang'
export const THEME_BG_LIGHT = '#f4f2ee'
export const THEME_BG_DARK = '#363940'

export interface BootInlineScriptOptions {
  readonly zhTitle?: string
}

export function buildBootInlineScript(options: BootInlineScriptOptions = {}): string {
  const zhTitleBlock = options.zhTitle
    ? `\n    if (lang === 'zh') {\n      document.title = ${JSON.stringify(options.zhTitle)};\n    }`
    : ''

  return `(function () {
  try {
    var stored = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    var isDark =
      stored === 'dark' ||
      (stored !== 'light' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    var resolved = isDark ? 'dark' : 'light';
    var csMeta = document.querySelector('meta[name="color-scheme"]');
    if (csMeta && (stored === 'light' || stored === 'dark')) {
      csMeta.content = stored;
    }
    var bg = isDark ? ${JSON.stringify(THEME_BG_DARK)} : ${JSON.stringify(THEME_BG_LIGHT)};
    document.documentElement.style.backgroundColor = 'var(--bg, ' + bg + ')';
    var tcMetas = document.querySelectorAll('meta[name="theme-color"]');
    for (var m = 0; m < tcMetas.length; m++) {
      tcMetas[m].content = bg;
    }
    document.documentElement.dataset.theme = resolved;
  } catch (e) {}
  try {
    var q = /[?&]lang=(zh|en)\\b/.exec(location.search);
    var lang = q ? q[1] : localStorage.getItem(${JSON.stringify(LANG_STORAGE_KEY)});
    if (lang !== 'zh' && lang !== 'en') {
      var langs = navigator.languages || [navigator.language || ''];
      lang = 'en';
      for (var i = 0; i < langs.length; i++) {
        var s = String(langs[i]).toLowerCase();
        if (/^zh\\b/.test(s)) {
          lang = 'zh';
          break;
        }
        if (/^en\\b/.test(s)) break;
      }
    }
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';
    document.documentElement.dataset.lang = lang;${zhTitleBlock}
  } catch (e) {}
})();`
}
