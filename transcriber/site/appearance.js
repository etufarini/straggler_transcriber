/*
 * appearance.js
 * Keep the static page and its native screenshot in the same color scheme.
 */
{
  const root = document.documentElement;
  const key = "straggler-transcriber-site-appearance";
  let mode = "system";
  try {
    const saved = localStorage.getItem(key);
    if (saved === "dark" || saved === "light") mode = saved;
  } catch {
    // The page can still follow the operating system without storage.
  }

  // With System selected the browser updates both CSS and picture automatically.
  function applyAppearance() {
    root.style.colorScheme = mode === "system" ? "light dark" : mode;
    const source = document.querySelector(".app-window source");
    if (source)
      source.media =
        mode === "system"
          ? "(prefers-color-scheme: light)"
          : mode === "light"
            ? "all"
            : "not all";
  }

  applyAppearance();
  document.addEventListener("DOMContentLoaded", () => {
    const group = document.getElementById("appearance");
    group.querySelector(`input[value="${mode}"]`).checked = true;
    group.hidden = false;
    applyAppearance();
    group.addEventListener("change", (event) => {
      mode = event.target.value;
      applyAppearance();
      try {
        localStorage.setItem(key, mode);
      } catch {
        // Keep the manual override for this page only.
      }
    });
  });
}
