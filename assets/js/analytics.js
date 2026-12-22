/* LabSyria: privacy-first website analytics (Azure Application Insights)
   ----------------------------------------------------------------------------
   Feeds Ops Central. Same approach as catenix.com/analytics.js: cookieless by
   design (disableCookiesUsage writes nothing to cookies or localStorage and
   stores no cross-session identifier on the device), Do-Not-Track respected,
   no session replay, hosted in West Europe.

   This lives in an external file ON PURPOSE. It previously shipped as the
   Microsoft minified snippet pasted inline into every page, and a single
   dropped ")" made the whole block unparseable, so the site recorded zero
   traffic from 19 Jul 2026 until this file replaced it. Minified code inlined
   into a template is not reviewable; a real file is, and build.py now parses
   every inline block anyway.

   Serves labsyria.com and learn.labsyria.com into the SAME App Insights
   component, which is what Ops Central expects (it strips both prefixes when
   grouping paths). */
(function () {
  var IKEY = '52c2a3ff-e80a-4ff6-8c43-49246680d457';
  var INGEST = 'https://westeurope-5.in.applicationinsights.azure.com';
  var CONNECTION_STRING = 'InstrumentationKey=' + IKEY +
    ';IngestionEndpoint=' + INGEST + '/' +
    ';LiveEndpoint=https://westeurope.livediagnostics.monitor.azure.com/' +
    ';ApplicationId=5e4432cf-ee4d-4145-9982-3e5d28c51919';

  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1') { return; }

  // No telemetry from local or dev copies.
  var HOSTS = ['labsyria.com', 'www.labsyria.com', 'learn.labsyria.com'];
  if (HOSTS.indexOf(location.hostname) === -1) { return; }

  var sent = false;

  /* Where this page view came from: a campaign tag, another site's host name, 'direct',
     or 'same site' when the visitor came from one of our own pages. Nothing is stored on
     the device, so the first source cannot be followed past the landing page, and
     'same site' says so instead of guessing. */
  function cameFrom() {
    try {
      var tag = /[?&]utm_source=([^&#]*)/.exec(location.search);
      if (tag && tag[1]) { return decodeURIComponent(tag[1].replace(/\+/g, ' ')).slice(0, 80); }
      var host = /^[a-z-]+:\/\/([^\/:?#]+)/i.exec(document.referrer || '');
      if (!host) { return 'direct'; }
      host = host[1].toLowerCase().replace(/^www\./, '');
      for (var i = 0; i < HOSTS.length; i++) { if (HOSTS[i].replace(/^www\./, '') === host) { return 'same site'; } }
      return host.slice(0, 80);
    } catch (e) { return 'unknown'; }
  }

  /* Lead events. Called by the site's forms after a submission succeeds, so
     leads can be counted next to traffic. Carries the lead kind, page and ad
     source only: never a name, phone number or anything typed into the form.
     Sent through the SDK when it loaded, otherwise straight to ingestion. */
  window.lsLead = function (kind) {
    try {
      var props = { kind: String(kind || 'other').slice(0, 40), page: location.pathname || '/', from: cameFrom() };
      try {
        var utm = new URLSearchParams(location.search).get('utm_source');
        if (utm) { props.utm_source = utm.slice(0, 80); }
      } catch (e) { /* old browser */ }
      if (window.labsyriaAI) {
        window.labsyriaAI.trackEvent({ name: 'Lead' }, props);
        window.labsyriaAI.flush();
        return;
      }
      fetch(INGEST + '/v2/track', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Microsoft.ApplicationInsights.' + IKEY.replace(/-/g, '') + '.Event',
          time: new Date().toISOString(),
          iKey: IKEY,
          tags: { 'ai.device.type': 'Browser', 'ai.operation.name': props.page, 'ai.internal.sdkVersion': 'labsyria-fallback:1' },
          data: { baseType: 'EventData', baseData: { ver: 2, name: 'Lead', properties: props } }
        }),
        mode: 'cors',
        keepalive: true
      })['catch'](function () { /* offline or blocked */ });
    } catch (e) { /* analytics must never break the page */ }
  };

  /* Two small signals beyond the page view, both without cookies.
     Tap: a visitor used a link that leads to us or to the app. Only the kind of link and
     the page it was on are sent, never the link itself, because a WhatsApp or email link
     can carry a number, an address or a typed message.
     Read: the page was on screen for 15 seconds and the visitor got halfway down it.
     Each is sent at most once per page load, straight to ingestion with keepalive so it
     survives the page being left. */
  function track(name, props) {
    try {
      props.page = location.pathname || '/';
      props.from = cameFrom();
      fetch(INGEST + '/v2/track', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Microsoft.ApplicationInsights.' + IKEY.replace(/-/g, '') + '.Event',
          time: new Date().toISOString(),
          iKey: IKEY,
          tags: { 'ai.device.type': 'Browser', 'ai.operation.name': props.page, 'ai.internal.sdkVersion': 'labsyria-event:1' },
          data: { baseType: 'EventData', baseData: { ver: 2, name: name, properties: props } }
        }),
        mode: 'cors',
        keepalive: true
      })['catch'](function () { /* offline or blocked */ });
    } catch (e) { /* analytics must never break the page */ }
  }

  function tapKind(a) {
    var href = a.href || '', host = a.hostname || '';
    if (/^tel:/i.test(href)) { return 'phone'; }
    if (/^mailto:/i.test(href)) { return 'email'; }
    if (host === 'apps.apple.com' || host === 'itunes.apple.com') { return 'app_store'; }
    if (host === 'play.google.com') { return 'play_store'; }
    // With a number it is a message to us. Without one it is a share button, which is not contact.
    if (host === 'wa.me' && /^\/\d/.test(a.pathname)) { return 'whatsapp'; }
    if (/(^|\.)whatsapp\.com$/.test(host) && /[?&]phone=\d/.test(a.search)) { return 'whatsapp'; }
    if (a.hasAttribute('download') || /\.(pdf|docx?|xlsx?|pptx?|csv|zip|apk|exe)$/i.test(a.pathname || '')) { return 'download'; }
    return '';
  }

  var tapped = {};
  function onTap(e) {
    try {
      // Real taps only, by any button except the right one.
      if (!e.isTrusted || e.button === 2 || !e.target || !e.target.closest) { return; }
      var a = e.target.closest('a[href]');
      var kind = a && tapKind(a);
      if (!kind || tapped[kind]) { return; }
      tapped[kind] = true;
      track('Tap', { kind: kind });
    } catch (err) { /* as above */ }
  }
  document.addEventListener('click', onTap, true);
  document.addEventListener('auxclick', onTap, true);

  var seconds = 0, halfway = false;
  function checkDepth() {
    var d = document.documentElement;
    if ((window.pageYOffset || d.scrollTop || 0) + window.innerHeight >= d.scrollHeight / 2) { halfway = true; }
  }
  var reading = setInterval(function () {
    if (document.visibilityState !== 'visible') { return; }
    seconds += 1;
    if (!halfway) { checkDepth(); }
    if (seconds >= 15 && halfway) {
      clearInterval(reading);
      track('Read', {});
    }
  }, 1000);

  /* Fallback beacon. Much of the audience is inside Syria, where the Azure CDN
     that hosts the SDK may be slow or unreachable. If the SDK never loads we
     would silently count nobody, so post one minimal pageview straight to the
     ingestion endpoint instead. Marked fallback:"1" so it is distinguishable. */
  function fallbackPageView() {
    if (sent) { return; }
    sent = true;
    try {
      var envelope = {
        name: 'Microsoft.ApplicationInsights.' + IKEY.replace(/-/g, '') + '.Pageview',
        time: new Date().toISOString(),
        iKey: IKEY,
        tags: {
          'ai.device.type': 'Browser',
          'ai.operation.name': location.pathname || '/',
          'ai.internal.sdkVersion': 'labsyria-fallback:1'
        },
        data: {
          baseType: 'PageviewData',
          baseData: {
            ver: 2,
            name: (document.title || '').slice(0, 200),
            url: location.href,
            properties: { refUri: document.referrer || '(direct)', fallback: '1' }
          }
        }
      };
      fetch(INGEST + '/v2/track', {
        method: 'POST',
        body: JSON.stringify(envelope),
        mode: 'cors',
        keepalive: true
      })['catch'](function () { /* offline or blocked: nothing more we can do */ });
    } catch (e) { /* analytics must never break the page */ }
  }

  var s = document.createElement('script');
  s.src = 'https://js.monitor.azure.com/scripts/b/ai.3.gbl.min.js';
  s.async = true;
  s.crossOrigin = 'anonymous';

  s.onerror = fallbackPageView;

  s.onload = function () {
    try {
      var ai = new window.Microsoft.ApplicationInsights.ApplicationInsights({
        config: {
          connectionString: CONNECTION_STRING,
          disableCookiesUsage: true,        // cookieless: no cookies, no localStorage
          disableAjaxTracking: true,
          disableFetchTracking: true,
          enableAutoRouteTracking: false,   // static site: one page view per load
          autoTrackPageVisitTime: true,
          disableExceptionTracking: false,
          enableUnhandledPromiseRejectionTracking: false
        }
      });
      ai.loadAppInsights();
      ai.trackPageView();
      sent = true;
      window.labsyriaAI = ai;
    } catch (e) {
      fallbackPageView();
    }
  };

  document.head.appendChild(s);

  // If the SDK has not reported within 8s (blocked, throttled, hung), count the visit anyway.
  setTimeout(fallbackPageView, 8000);
})();
