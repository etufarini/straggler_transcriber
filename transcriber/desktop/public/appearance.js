/*
 * appearance.js
 * Resolve the saved preference before the first paint, even if storage is blocked.
 */
{
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice;
  try {
    choice = localStorage.getItem('transcriber-appearance');
  } catch {
    // Follow the system for this session.
  }
  root.dataset.appearance = choice === 'light' || choice === 'dark' ? choice : 'system';

  // Keep the native control scheme and application palette in sync.
  function applyAppearance() {
    const mode = root.dataset.appearance;
    root.dataset.theme = mode === 'system' ? (system.matches ? 'dark' : 'light') : mode;
    root.style.colorScheme = root.dataset.theme;
  }
  applyAppearance();
  system.addEventListener('change', applyAppearance);
  document.addEventListener('change', (event) => {
    if (event.target.id !== 'appearance') return;
    root.dataset.appearance = event.target.value;
    applyAppearance();
    try {
      localStorage.setItem('transcriber-appearance', root.dataset.appearance);
    } catch {
      // The selected mode still works until the window closes.
    }
  });
}
