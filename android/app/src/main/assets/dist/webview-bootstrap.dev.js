"use strict";

(function () {
  'use strict';

  if (window.__meteorAndroid) return;
  var viewportContent = 'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';

  function fixViewport() {
    var meta = document.querySelector('meta[name="viewport"]');

    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      document.head.append(meta);
    }

    if (meta.content !== viewportContent) meta.content = viewportContent;
  }

  fixViewport();
  new MutationObserver(fixViewport).observe(document.head, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['content']
  });
  var style = document.createElement('style');
  style.id = 'meteor-android-viewport';
  style.textContent = 'html{overscroll-behavior:none!important;touch-action:manipulation!important}body{overscroll-behavior:none!important}#world,.touch-controls,[data-action]{touch-action:none!important}';
  document.head.append(style); // Do not cancel touchstart/touchmove: movement and attack use several fingers.

  window.addEventListener('wheel', function (event) {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, {
    capture: true,
    passive: false
  });
  window.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && ['+', '-', '=', '0'].includes(event.key)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener('resize', fixViewport);

  function handleBack() {
    var dialog = document.querySelector('dialog[open]');

    if (dialog) {
      if (dialog.dispatchEvent(new Event('cancel', {
        cancelable: true
      })) && dialog.open) dialog.close();
      return 'handled';
    }

    if (document.body.classList.contains('playing')) {
      document.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true
      }));
      return 'handled';
    }

    var lobby = document.querySelector('#lobby');
    if (!lobby) return 'history';

    if (lobby.dataset.page && lobby.dataset.page !== 'home') {
      var home = document.querySelector('.side-nav [data-route="home"]');

      if (home) {
        home.click();
        return 'handled';
      }
    }

    return 'exit';
  }

  Object.defineProperty(window, '__meteorAndroid', {
    value: Object.freeze({
      handleBack: handleBack
    })
  });
})();