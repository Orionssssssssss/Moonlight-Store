import { isMotionReduced, onMotionChange } from "./motion-preference.js";
import { $, el } from "./ui.js";

const camera = 2.2;
const bend = 60 * Math.PI / 180;
const radiusRatio = (camera - 1 + Math.cos(bend)) / (2 * camera * Math.sin(bend));
const wrap = (value, length) => ((value % length) + length) % length;

export function stars(rating) {
  return el("span", { class: "review-stars", role: "img", "aria-label": rating + " de 5 estrelas" },
    el("span", { "aria-hidden": "true" }, "★".repeat(rating)),
    el("span", { class: "review-stars-muted", "aria-hidden": "true" }, "★".repeat(5 - rating)));
}

export function createReviewReel(section, openReview) {
  const viewport = $(".review-window", section);
  const scene = $(".review-scene", section);
  const controls = $(".review-controls", section);
  const tiles = new Map();
  let items = [];
  let offset = 0;
  let radius = 0;
  let pitch = 0;
  let frame = 0;
  let last = 0;
  let hovered = false;
  let onScreen = false;
  let resumeTimer = 0;

  function createCard(review) {
    const badge = review.example ? "Demonstração" : review.preview ? "Prévia local" : review.purchase_verified ? "Compra verificada" : "Avaliação publicada";
    const node = el("button", { type: "button", class: "review-card" },
      el("span", { class: "review-card-top" },
        el("span", { class: "review-initial", "aria-hidden": "true" }, Array.from((review.author_name || "").trim())[0]?.toUpperCase() || "✦"),
        el("span", { class: "review-byline" }, el("strong", { class: "review-author" }, review.author_name), stars(review.rating))),
      el("span", { class: "review-copy" }, review.body),
      el("span", { class: "review-card-foot" },
        el("span", { class: "review-product" }, review.product_name),
        el("span", { class: "review-badge" }, badge)));
    node.addEventListener("click", () => openReview(review, node));
    return node;
  }

  function draw() {
    if (!items.length || !radius) return;
    const center = Math.round(offset);
    const animated = items.length > 1;
    const count = animated ? Math.ceil(bend / pitch) + 1 : 0;
    const used = new Set();
    // Mount only the cards near the arc, and the next cards just outside it.
    for (let distance = 0; distance <= count; distance++) {
      for (const index of distance ? [center - distance, center + distance] : [center]) {
        const slot = wrap(index, items.length);
        const review = items[slot];
        if (used.has(review.id)) continue;
        const angle = animated ? (index - offset) * pitch : 0;
        // Another copy can be closer to the camera when there are only two cards.
        if (Math.abs(angle) > 1.48) continue;
        used.add(review.id);
        let node = tiles.get(review.id);
        if (!node) {
          node = createCard(review);
          scene.append(node);
          tiles.set(review.id, node);
        }
        const opacity = Math.max(0, Math.min(1, (1.48 - Math.abs(angle)) / .4));
        node.style.transform = "translateZ(" + radius + "px) rotateY(" + -angle + "rad) translateZ(" + -radius + "px)";
        node.style.opacity = opacity;
        node.style.zIndex = 200 - Math.round(Math.abs(angle) * 100);
        node.style.pointerEvents = opacity > .28 ? "" : "none";
        const tabIndex = index === center ? 0 : -1;
        if (node.tabIndex !== tabIndex) node.tabIndex = tabIndex;
        const hidden = String(opacity <= .28);
        if (node.getAttribute("aria-hidden") !== hidden) node.setAttribute("aria-hidden", hidden);
      }
    }
    for (const [id, node] of tiles) {
      if (used.has(id)) continue;
      node.remove();
      tiles.delete(id);
    }
  }

  function measure() {
    const width = viewport.clientWidth;
    if (!width) return;
    const tileWidth = Math.min(332, Math.max(225, width * .45), width * .83);
    radius = Math.max(170, width * radiusRatio);
    pitch = (tileWidth + 18) / radius;
    scene.style.setProperty("--review-radius", radius * camera + "px");
    scene.style.setProperty("--review-width", tileWidth + "px");
    draw();
  }

  function tick(now) {
    offset = wrap(offset + Math.min(.08, (now - last) / 1000) / 4.7, items.length);
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    const running = items.length > 1 && onScreen && !document.hidden && !isMotionReduced()
      && !hovered && !resumeTimer && !viewport.matches(":focus-within") && !document.querySelector("dialog[open]");
    if (running && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!running) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  viewport.addEventListener("pointerover", event => {
    if (event.pointerType !== "touch" && event.target.closest(".review-card")) { hovered = true; sync(); }
  });
  viewport.addEventListener("pointerout", event => {
    if (event.relatedTarget instanceof Element && event.relatedTarget.closest(".review-card")) return;
    hovered = false;
    sync();
  });
  viewport.addEventListener("pointerleave", () => { hovered = false; sync(); });
  section.addEventListener("focusin", sync);
  section.addEventListener("focusout", () => requestAnimationFrame(sync));
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("close", () => requestAnimationFrame(sync), true);
  onMotionChange(sync);

  function step(direction, moveFocus = false) {
    if (items.length < 2) return;
    clearTimeout(resumeTimer);
    offset = wrap(Math.round(offset) + direction, items.length);
    draw();
    if (moveFocus) tiles.get(items[offset].id)?.focus({ preventScroll: true });
    resumeTimer = setTimeout(() => { resumeTimer = 0; sync(); }, 1600);
    sync();
  }

  viewport.addEventListener("keydown", event => {
    if (items.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    step(event.key === "ArrowRight" ? 1 : -1, true);
  });
  for (const button of controls.querySelectorAll("[data-review-step]")) {
    button.addEventListener("click", () => step(Number(button.dataset.reviewStep)));
  }
  if (typeof ResizeObserver === "function") new ResizeObserver(measure).observe(viewport);
  else window.addEventListener("resize", measure);
  if (typeof IntersectionObserver === "function") new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    sync();
  }, { threshold: .12 }).observe(viewport);
  else onScreen = true;

  return function show(reviews) {
    clearTimeout(resumeTimer);
    resumeTimer = 0;
    items = reviews;
    offset = 0;
    tiles.clear();
    scene.replaceChildren();
    hovered = false;
    viewport.hidden = !items.length;
    controls.hidden = items.length < 2;
    measure();
    sync();
  };
}
