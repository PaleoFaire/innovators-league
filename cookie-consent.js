/*
 * The visit-counting note at the foot of a first visit.
 *
 * The site sets no cookies. analytics.js counts visits with Plausible, which sets none either and
 * doesn't follow anyone across sites. This note says so once and lets a reader switch it off:
 * analytics.js checks the answer before it loads anything.
 *
 * The answer is kept in this browser under il_cookie_consent: "accepted" or "rejected".
 * To show the note again: TIL_CookieConsent.show()
 */
(function () {
  'use strict';

  var KEY = 'il_cookie_consent';

  function read() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function write(answer) { try { localStorage.setItem(KEY, answer); } catch (e) { /* private window */ } }

  var CSS = '.il-note{position:fixed;z-index:9000;left:16px;bottom:16px;display:flex;align-items:center;gap:4px 14px;max-width:calc(100vw - 32px);padding:8px 8px 8px 16px;' +
    'background:#1c1d28;border:1px solid rgba(255,255,255,.18);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.5);color:#e5e7eb;font:400 13px/1.4 Inter,system-ui,sans-serif}' +
    '.il-note a{color:inherit;text-decoration:underline;text-underline-offset:2px}' +
    '.il-note div{display:flex;flex:none}' +
    '.il-note button{min-height:36px;padding:0 12px;background:none;border:0;border-radius:7px;color:#e5e7eb;font:600 13px/1 Inter,system-ui,sans-serif;cursor:pointer}' +
    '.il-note button:hover{background:rgba(255,255,255,.1)}' +
    '.il-note button+button{background:rgba(255,255,255,.12)}' +
    '@media(max-width:560px){.il-note{left:8px;right:8px;bottom:8px;justify-content:space-between;max-width:none}.il-note button{min-height:44px}}';

  function close() { var note = document.getElementById('il-note'); if (note) note.remove(); }

  function show() {
    if (document.getElementById('il-note')) return;
    if (!document.getElementById('il-note-css')) {
      var style = document.createElement('style');
      style.id = 'il-note-css';
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    var prefix = window.TIL_DATA_PREFIX || '', note = document.createElement('div');
    note.id = 'il-note';
    note.className = 'il-note';
    note.setAttribute('role', 'region');
    note.setAttribute('aria-label', 'Counting visits');
    note.innerHTML = '<span>We count visits, with no cookies and no ads. <a href="' + prefix + 'privacy.html">Privacy</a></span>' +
      '<div><button type="button" data-answer="rejected">Turn off</button><button type="button" data-answer="accepted">OK</button></div>';
    note.addEventListener('click', function (e) {
      var answer = e.target.getAttribute && e.target.getAttribute('data-answer');
      if (!answer) return;
      write(answer);
      close();
      try { window.dispatchEvent(new CustomEvent('il:cookie-consent', { detail: { choice: answer } })); } catch (err) { /* old browser */ }
    });
    document.body.appendChild(note);
  }

  function init() { if (!read()) show(); }

  window.TIL_CookieConsent = {
    hasConsented: function () { return read() === 'accepted'; },
    hasRejected: function () { return read() === 'rejected'; },
    choice: read,
    show: show,
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) { /* private window */ } show(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
