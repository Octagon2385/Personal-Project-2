// Runs in the head, before the first paint.
(() => {
  'use strict';

  // Fetch the display font early. Browsers refuse font preloads for a page opened from disk.
  if (location.protocol !== 'file:') {
    document.head.append(Object.assign(document.createElement('link'), {
      rel: 'preload', as: 'font', type: 'font/woff2', crossOrigin: '', href: 'shared/fonts/saira.woff2',
    }));
  }

  // Coming back from a site: let that page shrink into the door it was opened from.
  const doorFor = (url) => (/\/fiori-elements\//.test(url) ? 'doorElements' : /\/freestyle\//.test(url) ? 'doorFreestyle' : '');
  const from = () => window.navigation?.activation?.from?.url || document.referrer;

  // The id of the door the visitor has just come back through, or ''.
  window.cameBackFrom = () => doorFor(from());

  window.addEventListener('pagereveal', (event) => {
    const door = event.viewTransition && document.getElementById(doorFor(from()));
    if (!door) return;
    door.style.viewTransitionName = 'door';
    const clear = () => { door.style.viewTransitionName = ''; };
    event.viewTransition.finished.then(clear, clear);
  });
})();
