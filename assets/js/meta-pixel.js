/* LabSyria: Meta Pixel, on unless the visitor says no (23 Dec 2026, Adnan)
   ----------------------------------------------------------------------------
   Lets LabSyria measure its Facebook/Instagram adverts and show them again to
   people who visited the site (e.g. the LIS page).
   - Most visitors: the pixel loads and a small bar says so, with a button to
     turn it off. "No" is remembered, stops it at once and removes its cookies.
   - UK / EU / Turkey (by the device's time zone), or time zone unknown: nothing
     loads until the visitor taps "Accept", because the law there needs a yes.
   - An earlier "no" and Do-Not-Track are always respected.
   The choice lives in localStorage ("ls_ads_consent") and can be changed from
   the privacy page. Never add this file to a page that shows patient results.

   Events: PageView on every page, ViewContent on /lims/, Contact when a
   WhatsApp or phone link is tapped, and window.lsTrack(name) for pages that
   report their own milestone (the careers form sends "JobApplication").
   No form content, name, phone or email is ever passed to Meta. */
(function () {
  /* old pixel (personal ad account) + LabSyria portfolio dataset (28 Nov 2026) */
  var PIXELS = ['1881264822202364', '1124939730442518'];
  var KEY = 'ls_ads_consent';
  var queue = [];
  window.lsTrack = function (name) { queue.push(name); if (window.fbq) flush(); };

  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function put(v) { try { localStorage.setItem(KEY, v); } catch (e) { } }
  function dnt() { return navigator.doNotTrack === '1' || window.doNotTrack === '1'; }

  /* places where the visitor must agree before anything loads */
  function askFirst() {
    var z = '';
    try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { }
    return !z || /^(Europe|Arctic)\/|^Atlantic\/(Azores|Canary|Faroe|Faeroe|Madeira|Reykjavik)$|^Asia\/(Nicosia|Famagusta)$|^(UTC|GMT|Etc\/|GB|Eire|WET|CET|MET|EET|Portugal|Poland|Turkey|Iceland)/.test(z);
  }

  /* stop a pixel that is already running and remove its cookies */
  function stop() {
    queue.length = 0;
    if (window.fbq) { try { window.fbq('consent', 'revoke'); } catch (e) { } }
    var h = location.hostname, d = h.split('.').slice(-2).join('.');
    ['_fbp', '_fbc'].forEach(function (c) {
      ['', ';domain=' + h, ';domain=.' + h, ';domain=.' + d].forEach(function (x) {
        document.cookie = c + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/' + x;
      });
    });
  }

  function flush() {
    while (queue.length) { try { window.fbq('trackCustom', queue.shift()); } catch (e) { } }
  }

  function load() {
    if (window.fbq) { try { window.fbq('consent', 'grant'); } catch (e) { } return; }
    /* Meta's base code, unminified */
    var n = window.fbq = function () {
      if (n.callMethod) n.callMethod.apply(n, arguments); else n.queue.push(arguments);
    };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    var s = document.createElement('script');
    s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
    PIXELS.forEach(function (id) { window.fbq('init', id); });
    window.fbq('track', 'PageView');
    if (/^\/lims(\/|$)/.test(location.pathname)) window.fbq('track', 'ViewContent', { content_name: 'LIS' });
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var h = a.getAttribute('href') || '';
      if (/wa\.me|api\.whatsapp\.com|^tel:/i.test(h)) { try { window.fbq('track', 'Contact'); } catch (x) { } }
    }, true);
    flush();
  }

  function bar(ask) {
    var b = document.createElement('div');
    b.id = 'ls-consent';
    b.setAttribute('role', 'region');
    b.setAttribute('aria-label', 'Advertising consent');
    b.style.cssText = 'position:fixed;inset-inline:12px;bottom:12px;z-index:9999;max-width:560px;margin-inline:auto;' +
      'background:#fff;color:#1b1f2a;border:1px solid #d9dee5;border-radius:12px;padding:12px 14px;' +
      'font-size:14px;line-height:1.5;display:flex;flex-wrap:wrap;gap:10px;align-items:center';
    var link = '<a href="/privacy/#ads">', yes = ['موافق', 'Accept'], no = ['لا، شكراً', 'No thanks'];
    var ar = 'نستخدم بكسل ميتا لقياس إعلاناتنا على فيسبوك وإنستغرام وإظهارها لزوّار الموقع. لا نرسل أي بيانات من النماذج. ' + link + 'التفاصيل</a>';
    var en = 'We use the Meta Pixel to measure our Facebook and Instagram adverts and show them to visitors of this site. No form data is sent. ' + link + 'Details</a>';
    if (!ask) {
      yes = ['حسناً', 'OK']; no = ['لا، أوقفوه', 'No, turn it off'];
      ar = 'يعمل على هذا الموقع بكسل ميتا لقياس إعلاناتنا على فيسبوك وإنستغرام وإظهارها لزوّار الموقع، ويمكنك إيقافه الآن. لا نرسل أي بيانات من النماذج. ' + link + 'التفاصيل</a>';
      en = 'This site runs the Meta Pixel to measure our Facebook and Instagram adverts and show them to visitors. You can turn it off now. No form data is sent. ' + link + 'Details</a>';
    }
    function two(t) { return '<span data-ar>' + t[0] + '</span><span data-en>' + t[1] + '</span>'; }
    b.innerHTML =
      '<p style="margin:0;flex:1 1 260px">' + two([ar, en]) + '</p>' +
      '<span style="display:flex;gap:8px">' +
      '<button type="button" data-v="yes" style="padding:8px 14px;border-radius:8px;border:0;background:#0b7a75;color:#fff;font:inherit;cursor:pointer">' + two(yes) + '</button>' +
      '<button type="button" data-v="no" style="padding:8px 14px;border-radius:8px;border:1px solid #c9cfd8;background:#fff;color:#1b1f2a;font:inherit;cursor:pointer">' + two(no) + '</button></span>';
    b.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('button[data-v]') : null;
      if (!t) return;
      put(t.getAttribute('data-v'));
      b.parentNode.removeChild(b);
      if (t.getAttribute('data-v') === 'yes') load(); else stop();
    });
    document.body.appendChild(b);
  }

  /* the privacy page offers a way to change the choice */
  window.lsAdsConsent = function (v) { put(v); if (v === 'yes') load(); else stop(); };

  function start() {
    if (dnt()) return;
    if (/^\/(results|verify)(\/|$)/.test(location.pathname)) return; /* results and certificates: never */
    var c = get();
    if (c === 'no') return;
    if (c === 'yes') return load();
    var ask = askFirst();
    if (!ask) load();
    bar(ask);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
