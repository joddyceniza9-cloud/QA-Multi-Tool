const workspaceToolTitle = document.querySelector('.tool-title');
if (window.parent !== window && workspaceToolTitle) {
  const sendToolTitle = () => window.parent.postMessage({
    type: 'multi-tool-title',
    title: workspaceToolTitle.textContent.trim()
  }, '*');
  window.addEventListener('message', event => {
    if (event.source !== window.parent || !event.data ||
        event.data.type !== 'multi-tool-navigation' || typeof event.data.hidden !== 'boolean') return;
    document.body.classList.toggle('workspace-navigation-hidden', event.data.hidden);
    sendToolTitle();
  });
  new MutationObserver(sendToolTitle).observe(workspaceToolTitle, { childList: true, characterData: true, subtree: true });
}

document.querySelectorAll('[data-drag-window]').forEach(panel => {
  const handle = panel.querySelector('[data-drag-handle]');
  if (!handle) return;

  handle.tabIndex = 0;
  handle.title = 'Drag or use arrow keys to move this window';
  let drag = null;
  let preferredWidth = 0;
  let positioned = false;

  function moveTo(left, top) {
    positioned = true;
    const width = Math.min(preferredWidth, Math.max(1, window.innerWidth - 8));
    panel.style.position = 'fixed';
    panel.style.width = `${width}px`;
    panel.style.margin = '0';
    panel.style.transform = 'none';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
    panel.style.left = `${Math.max(80 - width, Math.min(window.innerWidth - 80, left))}px`;
    panel.style.top = `${Math.max(0, Math.min(window.innerHeight - 48, top))}px`;
  }

  handle.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button, input, textarea, select, a, [contenteditable="true"]')) return;
    const rect = panel.getBoundingClientRect();
    preferredWidth = rect.width;
    drag = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  handle.addEventListener('pointermove', event => {
    if (drag) moveTo(event.clientX - drag.x, event.clientY - drag.y);
  });
  const stop = () => { drag = null; };
  handle.addEventListener('pointerup', stop);
  handle.addEventListener('pointercancel', stop);
  handle.addEventListener('lostpointercapture', stop);
  handle.addEventListener('keydown', event => {
    if (event.target !== handle || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const rect = panel.getBoundingClientRect();
    if (!preferredWidth) preferredWidth = rect.width;
    const step = event.shiftKey ? 40 : 10;
    moveTo(rect.left + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
      rect.top + (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0));
  });
  window.addEventListener('resize', () => {
    if (!positioned) return;
    moveTo(parseFloat(panel.style.left), parseFloat(panel.style.top));
  });
});
