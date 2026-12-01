const systemMotion = matchMedia("(prefers-reduced-motion: reduce)");
const key = "moonlight-motion-v1";
const eventName = "moonlight:motion-change";

export const isMotionReduced = () =>
  systemMotion.matches || document.documentElement.dataset.motion === "off";

export function onMotionChange(listener) {
  systemMotion.addEventListener("change", listener);
  window.addEventListener(eventName, listener);
}

export function setupMotionSettings() {
  let off = false;
  try { off = localStorage.getItem(key) === "off"; } catch { /* keep system preference */ }
  const footer = document.querySelector(".footer-end");
  const control = footer && document.createElement("button");

  function render() {
    if (off) document.documentElement.dataset.motion = "off";
    else delete document.documentElement.dataset.motion;
    if (control) {
      control.setAttribute("aria-pressed", String(isMotionReduced()));
      control.title = systemMotion.matches ? "Seu dispositivo já reduz animações" : "";
      control.disabled = systemMotion.matches;
    }
    window.dispatchEvent(new Event(eventName));
  }

  if (control) {
    control.type = "button";
    control.className = "motion-setting";
    control.textContent = "Reduzir animações";
    control.addEventListener("click", () => {
      off = !off;
      try { localStorage.setItem(key, off ? "off" : "on"); } catch { /* keep for this page */ }
      render();
    });
    footer.insertBefore(control, footer.querySelector("a"));
  }
  systemMotion.addEventListener("change", render);
  window.addEventListener("storage", event => {
    if (event.key !== key) return;
    off = event.newValue === "off";
    render();
  });
  render();
}
