(() => {
  'use strict';

  const toggle = document.querySelector('.workspace-toggle');
  const toolName = document.querySelector('.active-tool-name');
  const frames = document.querySelectorAll('.tool-frame');
  const sections = ['workspaceTopbar', 'workspaceHeading', 'workspaceTabs']
    .map(id => document.getElementById(id));

  function syncFrame(frame) {
    frame.contentWindow.postMessage({
      type: 'multi-tool-navigation',
      hidden: document.body.classList.contains('navigation-hidden')
    }, '*');
  }

  frames.forEach(frame => frame.addEventListener('load', () => syncFrame(frame)));
  document.querySelectorAll('.tool-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      toolName.textContent = tab.textContent.trim();
      const activeFrame = document.querySelector('.tool-frame.is-active');
      if (activeFrame) syncFrame(activeFrame);
    });
  });
  window.addEventListener('message', event => {
    const activeFrame = document.querySelector('.tool-frame.is-active');
    if (activeFrame && event.source === activeFrame.contentWindow &&
        event.data && event.data.type === 'multi-tool-title' && typeof event.data.title === 'string') {
      toolName.textContent = event.data.title;
    }
  });

  toggle.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    sections.forEach(section => { section.hidden = expanded; });
    document.body.classList.toggle('navigation-hidden', expanded);
    toggle.setAttribute('aria-expanded', String(!expanded));
    toggle.querySelector('span').textContent = expanded ? 'Show navigation' : 'Hide navigation';
    frames.forEach(syncFrame);
  });
})();
