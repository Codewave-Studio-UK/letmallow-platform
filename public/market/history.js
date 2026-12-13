// Register before the framework can attach its own navigation handler.
// Only take over demo entries when the local application handles the event.
window.addEventListener('popstate', (event) => {
  if (location.pathname !== '/' || !event.state?.letmallow) return;
  const restore = new Event('letmallow:restore', { cancelable: true });
  if (!window.dispatchEvent(restore)) event.stopImmediatePropagation();
}, true);
