/**
 * Motion Utilities — site-incrivel
 * Motion tokens, staggered reveals, micro-interactions, transitions
 * Adapted from transitions.dev + emilkowalski/skills + react-bits patterns
 */

// Motion tokens (CSS vars mirror tokens.css)
export const motion = {
  duration: {
    stagger: 40,
    micro: 80,
    quick: 150,
    fast: 250,
    medium: 350,
    slow: 400,
    verySlow: 500,
  },
  ease: {
    smoothOut: [0.22, 1, 0.36, 1],
    inOut: [0.42, 0, 0.58, 1],
    out: [0, 0, 0.2, 1],
    linear: [0, 0, 1, 1],
    bounce: [0.34, 1.36, 0.64, 1],
    bounceStrong: [0.34, 3.85, 0.64, 1],
  },
  distance: {
    micro: 4,
    small: 6,
    base: 8,
    medium: 12,
    large: 30,
  },
  scale: {
    large: 0.96,
    medium: 0.97,
    small: 0.98,
    tiny: 0.99,
  },
  blur: {
    small: 2,
    medium: 3,
    large: 8,
  },
};

// Convert cubic-bezier array to CSS string
export const cssEase = (arr) => `cubic-bezier(${arr.join(", ")})`;

// Check reduced motion preference
export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Staggered entrance animation
export function staggerIn(elements, options = {}) {
  const {
    startDelay = 0,
    staggerDelay = motion.duration.stagger,
    duration = motion.duration.fast,
    ease = motion.ease.smoothOut,
    from = { opacity: 0, translate: "0 12px" },
    to = { opacity: 1, translate: "0 0" },
    onComplete,
  } = options;

  if (prefersReducedMotion()) {
    elements.forEach(el => Object.assign(el.style, to));
    onComplete?.();
    return Promise.resolve();
  }

  const promises = [...elements].map((el, i) => {
    el.style.transition = `opacity ${duration}ms ${cssEase(ease)}, transform ${duration}ms ${cssEase(ease)}`;
    el.style.opacity = "0";
    el.style.transform = "translateY(12px)";

    return new Promise(resolve => {
      setTimeout(() => {
        requestAnimationFrame(() => {
          el.style.opacity = "1";
          el.style.transform = "translateY(0)";
          setTimeout(resolve, duration);
        });
      }, startDelay + i * staggerDelay);
    });
  });

  return Promise.all(promises).then(onComplete);
}

// Staggered exit animation
export function staggerOut(elements, options = {}) {
  const {
    staggerDelay = motion.duration.stagger,
    duration = motion.duration.quick,
    ease = motion.ease.inOut,
    to = { opacity: 0, translate: "0 -8px" },
    onComplete,
  } = options;

  if (prefersReducedMotion()) {
    elements.forEach(el => el.remove());
    onComplete?.();
    return Promise.resolve();
  }

  const promises = [...elements].map((el, i) => {
    el.style.transition = `opacity ${duration}ms ${cssEase(ease)}, transform ${duration}ms ${cssEase(ease)}`;
    return new Promise(resolve => {
      setTimeout(() => {
        el.style.opacity = "0";
        el.style.transform = "translateY(-8px)";
        setTimeout(() => { el.remove(); resolve(); }, duration);
      }, i * staggerDelay);
    });
  });

  return Promise.all(promises).then(onComplete);
}

// Reveal element on scroll (IntersectionObserver)
export function revealOnScroll(selector, options = {}) {
  const {
    rootMargin = "0px 0px -10% 0px",
    threshold = 0.1,
    once = true,
    className = "revealed",
    onReveal,
  } = options;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add(className);
        onReveal?.(entry.target);
        if (once) observer.unobserve(entry.target);
      }
    });
  }, { rootMargin, threshold });

  document.querySelectorAll(selector).forEach(el => observer.observe(el));
  return observer;
}

// Hero entrance animation (data-enter pattern)
export function heroEntrance(heroSelector = "[data-enter]") {
  const hero = document.querySelector(heroSelector);
  if (!hero || prefersReducedMotion()) return;

  const items = [...hero.querySelectorAll(".moon-copy > *, .hero-copy > *, .page-heading > *")];
  if (!items.length) return;

  items.forEach((node, i) => {
    node.style.opacity = "0";
    node.style.transform = "translateY(14px)";
    node.style.transition =
      `opacity ${motion.duration.slow}ms ${cssEase(motion.ease.smoothOut)} ${i * motion.duration.stagger}ms,` +
      `transform ${motion.duration.slow}ms ${cssEase(motion.ease.smoothOut)} ${i * motion.duration.stagger}ms`;
  });

  const play = () => requestAnimationFrame(() => {
    items.forEach(node => { node.style.opacity = "1"; node.style.transform = "none"; });
    setTimeout(() => items.forEach(node => {
      node.style.transition = "";
      node.style.transform = "";
      node.style.opacity = "";
    }), motion.duration.slow + items.length * motion.duration.stagger + 60);
  });

  if (document.fonts?.ready) document.fonts.ready.then(play, play);
  else play();
}

// Micro-interaction: button press
export function initButtonPress() {
  document.addEventListener("pointerdown", e => {
    const btn = e.target.closest(".button, .icon-button, .pill");
    if (btn && !btn.disabled) btn.style.transform = "scale(0.97)";
  }, { passive: true });

  document.addEventListener("pointerup", e => {
    const btn = e.target.closest(".button, .icon-button, .pill");
    if (btn) btn.style.transform = "";
  }, { passive: true });

  document.addEventListener("pointerleave", e => {
    const btn = e.target.closest(".button, .icon-button, .pill");
    if (btn) btn.style.transform = "";
  }, { passive: true });
}

// Micro-interaction: card hover lift
export function initCardHover(selector = ".product, .info-card, .category") {
  const cards = document.querySelectorAll(selector);
  cards.forEach(card => {
    card.style.transition = `transform ${motion.duration.fast}ms ${cssEase(motion.ease.smoothOut)}, box-shadow ${motion.duration.fast}ms ${cssEase(motion.ease.smoothOut)}`;

    card.addEventListener("mouseenter", () => {
      if (prefersReducedMotion()) return;
      card.style.transform = "translateY(-4px)";
      card.style.boxShadow = "0 20px 40px rgba(0,0,0,0.3), 0 8px 16px rgba(0,0,0,0.2)";
      card.style.zIndex = "10";
    });

    card.addEventListener("mouseleave", () => {
      card.style.transform = "";
      card.style.boxShadow = "";
      card.style.zIndex = "";
    });
  });
}

// Micro-interaction: image zoom on hover
export function initImageZoom(selector = ".product-art img, .info-card img") {
  const images = document.querySelectorAll(selector);
  images.forEach(img => {
    img.style.transition = `transform ${motion.duration.slow}ms ${cssEase(motion.ease.out)}`;
    const container = img.closest(".product-art, .info-card, .category");
    if (!container) return;

    container.addEventListener("mouseenter", () => {
      if (prefersReducedMotion()) return;
      img.style.transform = "scale(1.03)";
    });
    container.addEventListener("mouseleave", () => {
      img.style.transform = "scale(1)";
    });
  });
}

// Number pop-in animation (for counters, prices, countdowns)
export function numberPopIn(element, newValue, options = {}) {
  const {
    duration = motion.duration.fast,
    ease = motion.ease.bounce,
    format = v => String(v),
  } = options;

  if (prefersReducedMotion()) {
    element.textContent = format(newValue);
    return Promise.resolve();
  }

  const oldValue = element.textContent;
  element.style.display = "inline-block";
  element.style.transition = `transform ${duration}ms ${cssEase(ease)}, opacity ${duration}ms ${cssEase(ease)}`;
  element.style.transformOrigin = "center bottom";

  return new Promise(resolve => {
    // Scale down + fade out
    element.style.transform = "scale(0.8) translateY(4px)";
    element.style.opacity = "0.5";

    setTimeout(() => {
      element.textContent = format(newValue);
      // Pop in
      element.style.transform = "scale(1.1) translateY(-2px)";
      element.style.opacity = "1";

      setTimeout(() => {
        element.style.transform = "scale(1) translateY(0)";
        setTimeout(resolve, duration);
      }, duration * 0.6);
    }, duration * 0.4);
  });
}

// Success check animation
export function successCheck(container) {
  const mark = document.createElement("div");
  mark.className = "success-check-mark";
  mark.innerHTML = `
    <svg viewBox="0 0 24 24" width="48" height="48" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="2"
        stroke-dasharray="69" stroke-dashoffset="69"
        style="animation: check-circle ${motion.duration.verySlow}ms ${cssEase(motion.ease.bounce)} forwards;"/>
      <path d="M7 12l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
        stroke-dasharray="22" stroke-dashoffset="22"
        style="animation: check-path ${motion.duration.verySlow}ms ${cssEase(motion.ease.bounce)} ${motion.duration.fast}ms forwards;"/>
    </svg>
    <style>
      @keyframes check-circle { to { stroke-dashoffset: 0; } }
      @keyframes check-path { to { stroke-dashoffset: 0; } }
    </style>
  `;
  mark.style.color = "#86efac";
  mark.style.animation = `success-pop ${motion.duration.verySlow}ms ${cssEase(motion.ease.bounce)}`;
  container.appendChild(mark);

  return new Promise(resolve => setTimeout(() => {
    mark.style.animation = `success-pop ${motion.duration.fast}ms ${cssEase(motion.ease.inOut)} reverse`;
    setTimeout(() => { mark.remove(); resolve(); }, motion.duration.fast);
  }, 2000));
}

// Shimmer text effect
export function shimmerText(element) {
  const text = element.textContent;
  element.style.background = "linear-gradient(90deg, var(--muted) 25%, var(--text) 50%, var(--muted) 75%)";
  element.style.backgroundSize = "200% 100%";
  element.style.backgroundClip = "text";
  element.style.webkitBackgroundClip = "text";
  element.style.color = "transparent";
  element.style.animation = `shimmer ${motion.duration.verySlow * 3}ms ${cssEase(motion.ease.linear)} infinite`;
  element.dataset.shimmer = "true";
}

export function stopShimmerText(element) {
  if (element.dataset.shimmer) {
    element.style.animation = "";
    element.style.background = "";
    element.style.backgroundClip = "";
    element.style.webkitBackgroundClip = "";
    element.style.color = "";
    delete element.dataset.shimmer;
  }
}

// Skeleton reveal (placeholder → content)
export function skeletonReveal(skeletonEl, contentEl, options = {}) {
  const { duration = motion.duration.slow, ease = motion.ease.smoothOut } = options;

  if (prefersReducedMotion()) {
    skeletonEl.style.display = "none";
    contentEl.hidden = false;
    return Promise.resolve();
  }

  skeletonEl.style.transition = `opacity ${duration}ms ${cssEase(ease)}, filter ${duration}ms ${cssEase(ease)}`;
  contentEl.style.transition = `opacity ${duration}ms ${cssEase(ease)}, filter ${duration}ms ${cssEase(ease)}`;
  contentEl.hidden = false;
  contentEl.style.opacity = "0";
  contentEl.style.filter = `blur(${motion.blur.medium}px)`;

  return new Promise(resolve => {
    requestAnimationFrame(() => {
      skeletonEl.style.opacity = "0";
      skeletonEl.style.filter = `blur(${motion.blur.medium}px)`;

      setTimeout(() => {
        skeletonEl.style.display = "none";
        contentEl.style.opacity = "1";
        contentEl.style.filter = "none";
        setTimeout(resolve, duration);
      }, duration);
    });
  });
}

// Accordion expand/collapse (CSS grid-rows)
export function initAccordion(selector = ".accordion") {
  document.querySelectorAll(selector).forEach(accordion => {
    const summary = accordion.querySelector("summary");
    const content = accordion.querySelector(".accordion-content") || accordion.querySelector("[data-accordion-content]");
    if (!summary || !content) return;

    accordion.style.border = "1px solid var(--line)";
    accordion.style.borderRadius = "var(--radius-lg)";
    accordion.style.overflow = "hidden";
    accordion.style.background = "var(--surface)";

    content.style.display = "grid";
    content.style.gridTemplateRows = "0fr";
    content.style.transition = `grid-template-rows ${motion.duration.medium}ms ${cssEase(motion.ease.smoothOut)}`;

    const inner = content.firstElementChild;
    if (inner) {
      inner.style.minHeight = "0";
      inner.style.overflow = "hidden";
    }

    summary.addEventListener("click", e => {
      e.preventDefault();
      const isOpen = accordion.hasAttribute("open");

      if (!isOpen) {
        accordion.setAttribute("open", "");
        requestAnimationFrame(() => {
          const height = inner ? inner.scrollHeight : content.scrollHeight;
          content.style.gridTemplateRows = "1fr";
        });
      } else {
        content.style.gridTemplateRows = "0fr";
        setTimeout(() => accordion.removeAttribute("open"), motion.duration.medium);
      }
    });
  });
}

// Toast notification (banner stacking)
export function showToast(message, options = {}) {
  const { error = false, duration = 4000, action } = options;
  const toasts = document.getElementById("toasts");
  if (!toasts) return;

  const toast = document.createElement("div");
  toast.className = `notice toast${error ? " error" : ""}`;
  const text = document.createElement("span");
  text.textContent = message;
  toast.append(text);

  if (action) {
    const btn = document.createElement("button");
    btn.className = "link-button";
    btn.textContent = action.label;
    btn.onclick = () => { action.onClick(); toast.remove(); };
    toast.append(btn);
  }

  toasts.appendChild(toast);

  // Limit to 3 toasts
  while (toasts.children.length > 3) {
    toasts.firstElementChild.remove();
  }

  setTimeout(() => {
    toast.style.animation = `toast-in ${motion.duration.fast}ms ${cssEase(motion.ease.inOut)} reverse`;
    setTimeout(() => toast.remove(), motion.duration.fast);
  }, duration);
}

// Toggle switch animation
export function initToggle(selector = ".toggle input[type=checkbox]") {
  document.querySelectorAll(selector).forEach(input => {
    const wrapper = input.closest(".toggle");
    if (!wrapper) return;

    const thumb = wrapper.querySelector(".toggle-thumb") || document.createElement("span");
    thumb.className = "toggle-thumb";
    thumb.style.cssText = `
      display: block; width: 20px; height: 20px; border-radius: 50%;
      background: var(--bg); box-shadow: var(--shadow-soft);
      transform: translateX(${input.checked ? "24px" : "2px"});
      transition: transform ${motion.duration.fast}ms ${cssEase(motion.ease.bounce)};
    `;
    if (!wrapper.querySelector(".toggle-thumb")) wrapper.appendChild(thumb);

    input.addEventListener("change", () => {
      thumb.style.transform = `translateX(${input.checked ? "24px" : "2px"})`;
    });
  });
}

// Inject global motion styles (run once)
let motionStylesInjected = false;
export function injectMotionStyles() {
  if (motionStylesInjected) return;
  motionStylesInjected = true;

  const style = document.createElement("style");
  style.id = "motion-global-styles";
  style.textContent = `
    /* Section reveal */
    .store-section,
    .catalog-section,
    .hero-copy > *,
    .moon-copy > *,
    .page-heading > * {
      opacity: 0;
      transform: translateY(14px);
      transition: opacity ${motion.duration.slow}ms ${cssEase(motion.ease.smoothOut)},
                  transform ${motion.duration.slow}ms ${cssEase(motion.ease.smoothOut)};
    }
    .store-section.is-revealed,
    .catalog-section.is-revealed {
      opacity: 1;
      transform: none;
    }

    /* Staggered card entrance on page load */
    @keyframes ml-card-in {
      from { opacity: 0; transform: translateY(10px); }
      to { opacity: 1; transform: none; }
    }
    .product-grid > .product,
    .category-grid > .category {
      animation: ml-card-in 320ms ${cssEase(motion.ease.smoothOut)} backwards;
    }

    @media (prefers-reduced-motion: reduce) {
      .store-section,
      .catalog-section,
      .hero-copy > *,
      .moon-copy > *,
      .page-heading > *,
      .product-grid > .product,
      .category-grid > .category {
        opacity: 1;
        transform: none;
        animation: none;
        transition: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

// Initialize all micro-interactions (run once after page is hydrated)
let motionStarted = false;
export function initMotion() {
  if (motionStarted) return;
  motionStarted = true;

  injectMotionStyles();

  // Button press feedback
  initButtonPress();

  // Card hover states are handled by CSS
  initAccordion();
  initToggle();

  // Reveal sections as they scroll into view
  revealOnScroll(".store-section, .catalog-section", {
    className: "is-revealed",
    rootMargin: "0px 0px -8% 0px",
  });

  // Fallback: reveal any section not observed within 1.2s
  setTimeout(() => {
    document.querySelectorAll(".store-section, .catalog-section").forEach(sec => {
      sec.classList.add("is-revealed");
      sec.style.opacity = "";
      sec.style.transform = "";
    });
  }, 1200);

  // Hero entrance
  heroEntrance();
}

// Toggle public-animation state once for the page
export function initPageMotion() {
  initMotion();
}

// Page transition (side-by-side slide)
export function pageTransition(fromEl, toEl, direction = "left") {
  const isRTL = direction === "right";
  const translateX = isRTL ? "100%" : "-100%";
  const translateBack = isRTL ? "-100%" : "100%";

  if (prefersReducedMotion()) {
    fromEl?.remove();
    toEl.hidden = false;
    return Promise.resolve();
  }

  fromEl.style.transition = `transform ${motion.duration.fast}ms ${cssEase(motion.ease.smoothOut)}, opacity ${motion.duration.fast}ms ${cssEase(motion.ease.smoothOut)}`;
  toEl.style.transition = `transform ${motion.duration.fast}ms ${cssEase(motion.ease.smoothOut)}, opacity ${motion.duration.fast}ms ${cssEase(motion.ease.smoothOut)}`;

  toEl.hidden = false;
  toEl.style.transform = `translateX(${translateX})`;
  toEl.style.opacity = "0";

  return new Promise(resolve => {
    requestAnimationFrame(() => {
      fromEl.style.transform = `translateX(${translateBack})`;
      fromEl.style.opacity = "0";
      toEl.style.transform = "translateX(0)";
      toEl.style.opacity = "1";

      setTimeout(() => {
        fromEl.remove();
        toEl.style.transition = "";
        resolve();
      }, motion.duration.fast);
    });
  });
}

export default {
  motion,
  staggerIn,
  staggerOut,
  revealOnScroll,
  heroEntrance,
  initButtonPress,
  initCardHover,
  initImageZoom,
  numberPopIn,
  successCheck,
  shimmerText,
  stopShimmerText,
  skeletonReveal,
  initAccordion,
  showToast,
  initToggle,
  initMotion,
  pageTransition,
};
