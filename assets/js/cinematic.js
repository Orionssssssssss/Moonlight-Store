import { isMotionReduced, onMotionChange, setupMotionSettings } from "./motion-preference.js";
import { mountSilkBackground } from "./silk-background.js";
import { mountHeroNetwork } from "./hero-network.js";

(() => {
  if (!document.body.classList.contains("premium")) return;
  setupMotionSettings();

  function decorative(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    element.setAttribute("aria-hidden", "true");
    if (text) element.textContent = text;
    return element;
  }

  const atmosphere = decorative("div", "cinematic-atmosphere");
  const aurora = decorative("div", "cinematic-aurora");
  const silk = decorative("canvas", "silk-canvas");
  atmosphere.append(aurora, silk);
  document.body.prepend(atmosphere);
  mountSilkBackground(atmosphere);
  mountHeroNetwork(document.querySelector(".premium-hero"));

  const footer = document.querySelector("footer.footer");
  let words;
  let bandText;
  if (footer) {
    footer.classList.add("cinematic-footer");
    words = decorative("div", "cinematic-wordmark", "Moonlight");
    const band = decorative("div", "cinematic-band");
    bandText = decorative("div", "cinematic-band-text");
    for (let i = 0; i < 10; i++) {
      bandText.append(decorative("span", "", "Produtos digitais　✦　 Soluções para Discord　✦　 Sites sob medida　✦　"));
    }
    band.append(bandText);
    footer.prepend(words, band);
  }

  // Keep a gentle pointer response in browsers without a WebGL context.
  document.addEventListener("pointermove", event => {
    if (isMotionReduced() || event.pointerType === "touch" || atmosphere.hasAttribute("data-silk-ready")) return;
    atmosphere.style.setProperty("--silk-fallback-x", event.clientX + "px");
    atmosphere.style.setProperty("--silk-fallback-y", event.clientY + "px");
    atmosphere.setAttribute("data-silk-pointer", "");
  }, { passive: true });
  document.addEventListener("pointerout", event => {
    if (!event.relatedTarget) atmosphere.removeAttribute("data-silk-pointer");
  }, { passive: true });
  window.addEventListener("blur", () => atmosphere.removeAttribute("data-silk-pointer"));

  const precisionPointer = matchMedia("(hover: hover) and (pointer: fine)");
  let frame = 0;
  let observer;

  function paintScroll() {
    frame = 0;
    if (isMotionReduced()) return;

    const viewHeight = document.documentElement.clientHeight;
    const pageHeight = document.documentElement.scrollHeight - viewHeight;
    const progress = pageHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / pageHeight)) : 0;
    aurora.style.setProperty("--aurora-slide", (progress * 16 - 7).toFixed(2) + "vw");
    aurora.style.setProperty("--aurora-drift", (progress * 32 - 13).toFixed(2) + "vh");

    if (footer && viewHeight) {
      const bounds = footer.getBoundingClientRect();
      const revealed = Math.max(0, viewHeight - bounds.top);
      const depth = Math.min(1, revealed / Math.min(bounds.height || viewHeight, viewHeight));
      words.style.setProperty("--wordmark-drift", ((1 - depth) * 98).toFixed(1) + "px");
      bandText.style.setProperty("--band-drift", (-depth * 288).toFixed(1) + "px");
    }
  }

  function scheduleScroll() {
    if (!isMotionReduced() && !frame) frame = requestAnimationFrame(paintScroll);
  }

  const entrances = document.querySelectorAll([
    "main .section-heading", "main .studio-copy", "main .help-intro", "main .page-heading",
    "main .product-purchase", "footer.footer .footer-grid > div"
  ].join(", "));

  function syncMotion() {
    observer?.disconnect();
    if (isMotionReduced()) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      return;
    }

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          if (!target.matches(":focus-within")) target.dataset.cinematicEnter = "";
        }
      }, { threshold: .15 });

      for (const element of entrances) {
        if (!element.hasAttribute("data-cinematic-enter")) observer.observe(element);
      }
    }
    scheduleScroll();
  }

  // Keep the movement small so links remain easy to click.
  for (const button of document.querySelectorAll(".hero-message .button, .studio-copy .button, .footer-end > a")) {
    button.classList.add("cinematic-magnetic");

    function reset() {
      button.style.removeProperty("--magnet-x");
      button.style.removeProperty("--magnet-y");
    }

    button.addEventListener("pointermove", event => {
      if (event.pointerType === "touch" || !precisionPointer.matches || isMotionReduced()) return;
      const bounds = button.getBoundingClientRect();
      const movement = getComputedStyle(button).translate.split(" ");
      const currentX = parseFloat(movement[0]) || 0;
      const currentY = parseFloat(movement[1]) || 0;
      const x = Math.max(-5, Math.min(5, (event.clientX - bounds.left + currentX - bounds.width / 2) * .09));
      const y = Math.max(-4, Math.min(4, (event.clientY - bounds.top + currentY - bounds.height / 2) * .14));
      button.style.setProperty("--magnet-x", x.toFixed(1) + "px");
      button.style.setProperty("--magnet-y", y.toFixed(1) + "px");
    }, { passive: true });
    button.addEventListener("pointerleave", reset);
    button.addEventListener("blur", reset);
    onMotionChange(reset);
  }

  window.addEventListener("scroll", scheduleScroll, { passive: true });
  window.addEventListener("resize", scheduleScroll);
  onMotionChange(syncMotion);
  syncMotion();
})();
