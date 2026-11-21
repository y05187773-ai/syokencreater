/*
 * 簡易パスワード（荏田西小専用所見クリエイター）
 *
 * ・ブラウザの中だけで確認する「簡易的な鍵」です。ページのソースを読める人には回避できます。
 *   個人情報や秘密の情報をこのサイトに置かないでください。
 * ・パスワードを変えるときは、set-password.html を開いて新しいパスワードを入力し、
 *   表示された PASS_HASH の行を下の行と差し替えてください。
 */
(function () {
  var PASS_HASH = '468ba1fa8e18e214153005e118b0ead8e73cadaf8321ab87183a80d8282c1216';
  var SALT = 'edanishi-shoken-v1:';
  var KEY = 'edanishi-shoken-gate';

  function stored() {
    try { return sessionStorage.getItem(KEY) === PASS_HASH || localStorage.getItem(KEY) === PASS_HASH; }
    catch (e) { return false; }
  }
  window.ShokenGate = {
    lock: function () {
      try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch (e) {}
      location.reload();
    }
  };
  if (stored()) return;

  var root = document.documentElement;
  root.classList.add('gate-locked');
  var css = document.createElement('style');
  css.textContent =
    'html.gate-locked body>*:not(#gate){display:none!important}' +
    '#gate{position:fixed;inset:0;display:grid;place-items:center;padding:16px;background:#f2f8f3;z-index:9999;' +
    'font-family:"BIZ UDPGothic","Hiragino Sans","Yu Gothic UI","Meiryo",sans-serif;color:#2b3a33}' +
    '#gate .box{width:min(420px,100%);background:#fff;border-radius:22px;padding:30px 28px 26px;box-shadow:0 2px 0 #dbe8df,0 22px 44px -26px rgba(60,154,95,.55)}' +
    '#gate .seal{display:inline-grid;place-items:center;width:44px;height:44px;background:#3c9a5f;color:#fff;border-radius:50% 50% 50% 14px;font-size:21px;font-weight:700;margin-bottom:12px}' +
    '#gate h1{font-family:"Zen Maru Gothic","BIZ UDPGothic",sans-serif;font-size:20px;margin:0 0 4px;letter-spacing:.04em}' +
    '#gate p{margin:0 0 18px;font-size:13.5px;color:#4d5e56;line-height:1.7}' +
    '#gate label{display:block;font-size:13px;font-weight:700;margin-bottom:6px}' +
    '#gate input[type=password]{width:100%;font:inherit;font-size:16px;padding:10px 12px;border:2px solid #dbe8df;border-radius:12px;outline:none}' +
    '#gate input[type=password]:focus{border-color:#3c9a5f}' +
    '#gate .rem{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:400;margin:12px 0 18px;color:#4d5e56}' +
    '#gate button{width:100%;font:inherit;font-weight:700;font-size:16px;padding:12px;border:0;border-radius:99px;background:#3c9a5f;color:#fff;cursor:pointer;box-shadow:inset 0 -4px 0 rgba(0,0,0,.14)}' +
    '#gate .err{min-height:1.6em;margin:10px 0 0;font-size:13px;color:#e0534a;font-weight:700}' +
    '#gate .shake{animation:gshake .35s}' +
    '@keyframes gshake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}' +
    '@media (prefers-reduced-motion:reduce){#gate .shake{animation:none}}' +
    '@media (prefers-color-scheme:dark){#gate{background:#141b17;color:#e6efe9}#gate .box{background:#1c2420;box-shadow:none}' +
    '#gate p,#gate .rem{color:#c4d2ca}#gate input[type=password]{background:#222c27;color:#e6efe9;border-color:#2f3b35}}';
  document.head.appendChild(css);

  function sha256(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }

  function show() {
    var g = document.createElement('div');
    g.id = 'gate';
    g.innerHTML =
      '<form class="box" autocomplete="off">' +
      '<span class="seal" aria-hidden="true">所</span>' +
      '<h1>荏田西小専用所見クリエイター</h1>' +
      '<p>荏田西小学校の教職員用です。パスワードを入力してください。</p>' +
      '<label for="gatePw">パスワード</label>' +
      '<input type="password" id="gatePw" required autofocus>' +
      '<label class="rem"><input type="checkbox" id="gateRem"> このパソコンでは次回から入力を省く</label>' +
      '<button type="submit">開く</button>' +
      '<div class="err" id="gateErr" role="alert"></div>' +
      '</form>';
    document.body.appendChild(g);
    var form = g.querySelector('form'), pw = g.querySelector('#gatePw'), err = g.querySelector('#gateErr');
    pw.focus();
    if (!(window.crypto && crypto.subtle)) {
      err.textContent = 'このブラウザではパスワードを確認できません。Chrome または Edge で開いてください。';
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!(window.crypto && crypto.subtle)) return;
      sha256(SALT + pw.value).then(function (h) {
        if (h === PASS_HASH) {
          try {
            sessionStorage.setItem(KEY, h);
            if (g.querySelector('#gateRem').checked) localStorage.setItem(KEY, h);
          } catch (x) {}
          root.classList.remove('gate-locked');
          g.remove();
        } else {
          err.textContent = 'パスワードが違います。';
          form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
          pw.select();
        }
      });
    });
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
