/*
 * Google Analytics – bare etter samtykke (ekomloven § 3-15).
 *
 * Lastes av index.html og av hvert spill i public/underholdning/. Uten et «ja»
 * hentes ingenting fra Google, og window.gtag finnes ikke; alle kall i appen og
 * spillene sjekker det først. Spørsmålet stilles av SamtykkeSporsmal.tsx.
 */
(function () {
  var ID = 'G-E4J774CTXF';
  var NOKKEL = 'minio:statistikk';
  var MAANEDER = 12; // spør på nytt etter et år

  function les() {
    try {
      var s = JSON.parse(localStorage.getItem(NOKKEL) || 'null');
      if (!s || (s.svar !== 'ja' && s.svar !== 'nei')) return null;
      if (Date.now() - s.tid > MAANEDER * 30 * 864e5) return null;
      return s.svar;
    } catch (e) {
      return null;
    }
  }

  function start() {
    window['ga-disable-' + ID] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    if (document.getElementById('ga-skript')) return;
    window.gtag('js', new Date());
    window.gtag('config', ID);
    var s = document.createElement('script');
    s.id = 'ga-skript';
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(s);
  }

  function stopp() {
    window['ga-disable-' + ID] = true;
    window.gtag = undefined;
    // Kapslene ligger på toppdomenet (.minio.no), så begge varianter må slettes.
    var domener = ['', '; domain=' + location.hostname, '; domain=.' + location.hostname.split('.').slice(-2).join('.')];
    document.cookie.split(';').forEach(function (c) {
      var navn = c.split('=')[0].trim();
      if (!/^_ga(_|$)/.test(navn)) return;
      domener.forEach(function (d) {
        document.cookie = navn + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
      });
    });
  }

  window.minioAnalyse = {
    /** 'ja', 'nei' eller null (ikke svart). */
    svar: les,
    settSvar: function (svar) {
      try { localStorage.setItem(NOKKEL, JSON.stringify({ svar: svar, tid: Date.now() })); } catch (e) { /* blokkert lagring */ }
      if (svar === 'ja') start(); else stopp();
    },
  };

  // Prerender-roboten skal aldri telles.
  if (!window.__MINIO_PRERENDER && les() === 'ja') start();
})();
