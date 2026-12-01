import { $, el } from "./ui.js";
import { catalogImage } from "./content.js";
import { cardWidth, focalLength, ringPose, warpProgress } from "./warp-motion.js";

const wrap = (index, length) => ((index % length) + length) % length;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const delay = 5600;

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function createHeroCarousel(stage, openProduct) {
  const viewport = $(".warp-viewport", stage);
  const layer = $(".warp-layer", stage);
  const mascotButton = $(".warp-mascot", stage);
  const mascotFace = $(".warp-face", mascotButton);
  const mascotImage = $("img", mascotFace);
  const leftFlare = $(".warp-flare-left", stage);
  const rightFlare = $(".warp-flare-right", stage);
  const controls = $(".warp-controls", stage);
  const pauseButton = $("[data-warp-pause]", controls);
  const announcement = $("[data-warp-status]", stage);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const mascot = { name: "Mascote Moonlight", node: mascotButton };
  const mounted = new Map([[mascot, mascotButton]]);
  let deck = [mascot];
  let position = 0;
  let selected = 0;
  let scale = 1;
  let frame = 0;
  let timer = 0;
  let drag;
  let paused = false;
  let onScreen = true;
  let mascotAnimation;
  let viewportBounds;

  function removeEntry(entry) {
    if (!deck.includes(entry)) return;
    const current = deck[wrap(selected, deck.length)];
    deck = deck.filter(item => item !== entry);
    cancelAnimationFrame(frame);
    position = selected = Math.max(0, deck.indexOf(current));
    updateMode();
  }

  function card(entry) {
    if (entry.node) return entry.node;
    const photo = el("img", { alt: "", decoding: "async", referrerpolicy: "no-referrer" });
    photo.addEventListener("error", () => removeEntry(entry), { once: true });
    photo.src = entry.image;
    const button = el("button", {
      type: "button", class: "warp-card", "aria-label": "Ver " + entry.name
    }, el("span", { class: "warp-face" }, photo, el("span", { class: "warp-name" }, entry.name)));
    button.addEventListener("click", () => openProduct(entry.product, button));
    entry.node = button;
    return button;
  }

  function draw() {
    const front = deck[wrap(Math.round(position), deck.length)];
    const nearest = new Map();
    if (deck.length === 1) nearest.set(mascot, 0);
    else {
      const middle = Math.round(position);
      for (const index of [middle, middle + 1, middle - 1, middle + 2, middle - 2]) {
        const offset = index - position;
        const entry = deck[wrap(index, deck.length)];
        const prior = nearest.get(entry);
        if (Math.abs(offset) < 1.3 && (prior === undefined || Math.abs(offset) < Math.abs(prior))) nearest.set(entry, offset);
      }
    }
    for (const [entry, node] of mounted) {
      if (!nearest.has(entry)) {
        node.remove();
        mounted.delete(entry);
      }
    }

    let left = 0;
    let right = 0;
    for (const [entry, offset] of nearest) {
      const node = card(entry);
      if (!mounted.has(entry)) {
        layer.append(node);
        mounted.set(entry, node);
      }
      const { x, depth, yaw } = ringPose(offset);
      const fade = clamp((1.3 - Math.abs(offset)) / .38, 0, 1);
      const flip = Math.abs(yaw) > Math.PI / 2 ? yaw - Math.sign(yaw) * Math.PI : yaw;
      node.style.transform = "translate(-50%, -50%) translate3d(" + x * scale + "px, 0, " + -depth * scale + "px) rotateY(" + flip + "rad)";
      node.style.opacity = fade * (1 - .44 * Math.min(1, Math.abs(offset)));
      node.style.zIndex = Math.round(800 - depth);
      const isFront = entry === front;
      if (node.hasAttribute("data-front") !== isFront || !node.hasAttribute("aria-hidden")) {
        node.tabIndex = isFront ? 0 : -1;
        node.setAttribute("aria-hidden", String(!isFront));
        node.toggleAttribute("data-front", isFront);
      }
      const intensity = fade * Math.exp(-(((Math.abs(offset) - .82) / .29) ** 2));
      if (x < 0) left = Math.max(left, intensity);
      if (x > 0) right = Math.max(right, intensity);
    }
    leftFlare.style.opacity = left;
    rightFlare.style.opacity = right;
  }

  function resize() {
    viewportBounds = undefined;
    const { clientWidth: width, clientHeight: height } = viewport;
    const cardScale = deck.length === 1
      ? Math.min(width * .87, height * .86, 456) / cardWidth
      : Math.min(width / 495, height / 365);
    scale = Math.max(.1, cardScale);
    viewport.style.setProperty("--warp-card-width", cardWidth * scale + "px");
    viewport.style.setProperty("--warp-perspective", focalLength * scale + "px");
    draw();
  }

  function schedule() {
    clearTimeout(timer);
    if (deck.length < 2 || paused || reduced.matches || drag || !onScreen || document.hidden
      || stage.matches(":hover, :focus-within") || document.querySelector("dialog[open]")) return;
    timer = setTimeout(() => {
      if (!stage.matches(":hover, :focus-within") && !document.hidden && !document.querySelector("dialog[open]")) {
        moveTo(selected + 1);
      } else schedule();
    }, delay);
  }

  function moveTo(target, user = false, restoreFocus = false, instant = false) {
    if (deck.length < 2) return;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    selected = target;
    const start = position;
    function finish() {
      position = selected = wrap(target, deck.length);
      draw();
      const front = deck[selected];
      if (user) announcement.textContent = front.name;
      if (restoreFocus && (!document.activeElement || document.activeElement === document.body
        || layer.contains(document.activeElement))) front.node?.focus({ preventScroll: true });
      schedule();
    }
    if (instant || reduced.matches || target === start) { finish(); return; }
    const began = performance.now();
    function tick(now) {
      const progress = clamp((now - began) / (user ? 460 : 780), 0, 1);
      if (progress >= 1) { finish(); return; }
      position = start + (target - start) * warpProgress(progress);
      draw();
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  function updateMode() {
    const multiple = deck.length > 1;
    mascotFace.style.removeProperty("transform");
    stage.toggleAttribute("data-warp-multiple", multiple);
    stage.setAttribute("aria-label", multiple ? "Carrossel de produtos" : "Mascote da Moonlight Store");
    if (multiple) stage.setAttribute("aria-roledescription", "carrossel");
    else stage.removeAttribute("aria-roledescription");
    controls.hidden = !multiple;
    pauseButton.hidden = reduced.matches;
    pauseButton.textContent = paused ? "Retomar" : "Pausar";
    resize();
    schedule();
  }

  for (const button of controls.querySelectorAll("[data-warp-step]")) {
    button.addEventListener("click", event => moveTo(selected + Number(button.dataset.warpStep), true, false, event.detail === 0));
  }
  pauseButton.addEventListener("click", () => {
    paused = !paused;
    pauseButton.textContent = paused ? "Retomar" : "Pausar";
    if (paused) {
      cancelAnimationFrame(frame);
      position = selected = Math.round(position);
      draw();
    }
    schedule();
  });

  stage.addEventListener("keydown", event => {
    if (deck.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    moveTo(selected + (event.key === "ArrowRight" ? 1 : -1), true, layer.contains(document.activeElement), true);
  });
  viewport.addEventListener("pointerdown", event => {
    if (deck.length < 2 || reduced.matches || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: position, moved: false };
    clearTimeout(timer);
  });
  viewport.addEventListener("pointermove", event => {
    if (deck.length === 1 && event.pointerType === "mouse" && !reduced.matches) {
      const box = viewportBounds ??= viewport.getBoundingClientRect();
      const offset = clamp((event.clientX - box.left) / Math.max(1, box.width) - .5, -.5, .5);
      mascotFace.style.transform = "perspective(900px) rotateY(" + offset * 14 + "deg)";
      return;
    }
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(event.clientY - drag.y)) {
      drag.moved = true;
      drag.origin = position + dx / (200 * scale);
      cancelAnimationFrame(frame);
      viewport.setPointerCapture(event.pointerId);
    }
    if (drag.moved) {
      position = drag.origin - dx / (200 * scale);
      draw();
    }
  });
  function endDrag(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const released = drag;
    drag = undefined;
    if (released.moved) moveTo(Math.round(position), true);
    else schedule();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) viewport.addEventListener(type, endDrag);
  viewport.addEventListener("pointerleave", () => {
    viewportBounds = undefined;
    mascotFace.style.removeProperty("transform");
    if (drag && !drag.moved) { drag = undefined; schedule(); }
  });
  mascotButton.addEventListener("click", event => {
    if (deck.length > 1) { moveTo(selected + 1, true, true, event.detail === 0); return; }
    announcement.textContent = mascot.name;
    if (event.detail === 0 || reduced.matches) return;
    mascotAnimation?.cancel();
    mascotAnimation = mascotImage.animate?.([
      { transform: "translateY(0)" },
      { transform: "translateY(-11px) rotate(4deg) scale(1.025)", offset: .48 },
      { transform: "translateY(0)" }
    ], { duration: 420, easing: "ease-in-out", composite: "add" });
  });

  for (const type of ["pointerenter", "pointerleave", "focusin", "focusout"]) {
    stage.addEventListener(type, () => requestAnimationFrame(schedule));
  }
  document.addEventListener("visibilitychange", schedule);
  document.addEventListener("close", schedule, true);
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      cancelAnimationFrame(frame);
      position = selected = Math.round(position);
      mascotAnimation?.cancel();
      mascotFace.style.removeProperty("transform");
    }
    updateMode();
  });
  if (typeof ResizeObserver === "function") new ResizeObserver(resize).observe(viewport);
  else window.addEventListener("resize", resize);
  if (typeof IntersectionObserver === "function") new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    stage.toggleAttribute("data-offscreen", !onScreen);
    schedule();
  }).observe(stage);

  updateMode();
  return {
    setProducts(products) {
      cancelAnimationFrame(frame);
      const entries = products.flatMap(product => {
        const image = catalogImage(product.image_url);
        return image ? [{ product, name: product.name, image }] : [];
      });
      deck = [mascot, ...shuffle(entries)];
      position = selected = 0;
      updateMode();
    }
  };
}
