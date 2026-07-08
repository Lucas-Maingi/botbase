/**
 * Embeddable chat widget loader.
 *
 * Usage on any website:
 *   <script src="https://YOUR-APP.com/widget.js" data-chatbot-id="UUID" defer></script>
 *
 * The chat UI itself lives in a cross-origin iframe served by the SaaS app,
 * so the host page's CSS/JS can never break (or read) the chat, and the chat
 * can never touch the host page beyond this loader's own elements.
 */
(function () {
  'use strict';

  if (window.__chatWidgetLoaded) return; // guard against double-inclusion
  window.__chatWidgetLoaded = true;

  var script =
    document.currentScript ||
    document.querySelector('script[data-chatbot-id]');
  if (!script) {
    console.error('[chat-widget] Could not find the widget <script> tag.');
    return;
  }

  var chatbotId = script.getAttribute('data-chatbot-id');
  if (!chatbotId || !/^[0-9a-fA-F-]{36}$/.test(chatbotId)) {
    console.error('[chat-widget] Missing or invalid data-chatbot-id attribute.');
    return;
  }

  var host;
  try {
    host = script.getAttribute('data-host') || new URL(script.src).origin;
  } catch (e) {
    console.error('[chat-widget] Could not determine widget host.');
    return;
  }

  // ── Session persists across page loads via localStorage ────────────────
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  var sessionKey = 'cw_session_' + chatbotId;
  var sessionId;
  try {
    sessionId = localStorage.getItem(sessionKey);
    if (!sessionId || !/^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) {
      sessionId = uuid();
      localStorage.setItem(sessionKey, sessionId);
    }
  } catch (e) {
    sessionId = uuid(); // localStorage blocked (private mode) — session lasts one page view
  }

  // ── Elements ────────────────────────────────────────────────────────────
  var Z = '2147483000';
  var color = '#4f46e5';
  var isOpen = false;
  var iframeLoaded = false;

  var container = document.createElement('div');
  container.setAttribute('data-chat-widget', '');

  var button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', 'Open chat');
  button.style.cssText =
    'position:fixed;bottom:20px;right:20px;width:60px;height:60px;border-radius:50%;' +
    'border:none;cursor:pointer;z-index:' + Z + ';display:flex;align-items:center;' +
    'justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,.25);' +
    'transition:transform .15s ease;background:' + color + ';padding:0;';
  button.onmouseenter = function () { button.style.transform = 'scale(1.06)'; };
  button.onmouseleave = function () { button.style.transform = 'scale(1)'; };

  var CHAT_ICON =
    '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var CLOSE_ICON =
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  button.innerHTML = CHAT_ICON;

  var frameWrap = document.createElement('div');
  frameWrap.style.cssText =
    'position:fixed;bottom:92px;right:20px;width:380px;height:min(620px,calc(100vh - 112px));' +
    'z-index:' + Z + ';border-radius:16px;overflow:hidden;' +
    'box-shadow:0 12px 40px rgba(0,0,0,.3);background:#fff;' +
    'opacity:0;transform:translateY(12px) scale(.98);pointer-events:none;' +
    'transition:opacity .18s ease,transform .18s ease;';

  function applyMobileLayout() {
    if (window.innerWidth < 480) {
      frameWrap.style.width = '100vw';
      frameWrap.style.height = '100%';
      frameWrap.style.right = '0';
      frameWrap.style.bottom = '0';
      frameWrap.style.borderRadius = '0';
    } else {
      frameWrap.style.width = '380px';
      frameWrap.style.height = 'min(620px, calc(100vh - 112px))';
      frameWrap.style.right = '20px';
      frameWrap.style.bottom = '92px';
      frameWrap.style.borderRadius = '16px';
    }
  }
  window.addEventListener('resize', applyMobileLayout);
  applyMobileLayout();

  var iframe = document.createElement('iframe');
  iframe.title = 'Chat widget';
  iframe.setAttribute('allow', 'clipboard-write');
  iframe.style.cssText = 'width:100%;height:100%;border:none;display:block;background:#fff;';
  frameWrap.appendChild(iframe);

  // ── Behaviour ───────────────────────────────────────────────────────────
  function setOpen(open) {
    isOpen = open;
    if (open && !iframeLoaded) {
      // Lazy-load the chat app only on first open.
      iframe.src =
        host + '/widget/' + encodeURIComponent(chatbotId) +
        '?session=' + encodeURIComponent(sessionId);
      iframeLoaded = true;
    }
    frameWrap.style.opacity = open ? '1' : '0';
    frameWrap.style.transform = open
      ? 'translateY(0) scale(1)'
      : 'translateY(12px) scale(.98)';
    frameWrap.style.pointerEvents = open ? 'auto' : 'none';
    button.innerHTML = open ? CLOSE_ICON : CHAT_ICON;
    button.setAttribute('aria-label', open ? 'Close chat' : 'Open chat');
  }

  button.addEventListener('click', function () { setOpen(!isOpen); });

  // The iframe's close button posts a message back to us.
  window.addEventListener('message', function (event) {
    if (event.origin !== host) return; // only trust our own app
    if (event.data && event.data.type === 'cw:close') setOpen(false);
  });

  // ── Fetch appearance config (button color); fall back to defaults ──────
  fetch(host + '/api/widget/' + encodeURIComponent(chatbotId) + '/config')
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (config) {
      if (config && /^#[0-9a-fA-F]{6}$/.test(config.primaryColor || '')) {
        color = config.primaryColor;
        button.style.background = color;
      }
    })
    .catch(function () { /* keep defaults */ });

  function mount() {
    container.appendChild(frameWrap);
    container.appendChild(button);
    document.body.appendChild(container);
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
