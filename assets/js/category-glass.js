import { el } from "./ui.js";

export function createCategoryGlass(root) {
  const lens = el("span", { class: "category-glass-lens", "aria-hidden": "true", hidden: true });
  const track = el("div", { class: "category-glass-track" }, lens);
  root.append(track);

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const ease = getComputedStyle(root).getPropertyValue("--ease").trim() || "ease-out";
  let buttons = [];
  let active;
  let motion;

  function position(animate = false) {
    if (!active || root.hidden) return;
    const width = active.offsetWidth;
    if (!width) return;

    const origin = animate && !reduced.matches && !lens.hidden && lens.animate
      ? lens.getBoundingClientRect() : null;
    motion?.cancel();
    const target = active.offsetLeft;
    const transform = "translate3d(" + target + "px, -50%, 0)";
    lens.style.inlineSize = width + "px";
    lens.style.transform = transform;
    lens.hidden = false;

    if (origin) {
      const delta = origin.left - lens.getBoundingClientRect().left;
      motion = lens.animate([
        { transform: "translate3d(" + (target + delta) + "px, -50%, 0) scaleX(" + origin.width / width + ")" },
        { transform }
      ], { duration: 245, easing: ease });
    }
  }

  function keepInView(button) {
    const start = button.offsetLeft + track.offsetLeft - 5;
    const end = start + button.offsetWidth + 10;
    if (start < root.scrollLeft) root.scrollLeft = start;
    else if (end > root.scrollLeft + root.clientWidth) root.scrollLeft = end - root.clientWidth;
  }

  function select(id, animate = false) {
    const next = buttons.find(button => button.dataset.category === id);
    if (!next || next === active) return;
    active = next;
    keepInView(next);
    position(animate);
  }

  root.addEventListener("keydown", event => {
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const choices = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1 };
    if (!Object.hasOwn(choices, event.key)) return;
    event.preventDefault();
    const next = buttons[Math.max(0, Math.min(buttons.length - 1, choices[event.key]))];
    next.focus({ preventScroll: true });
    next.click();
  });

  const fit = () => position();
  let observer;
  if (typeof ResizeObserver === "function") {
    observer = new ResizeObserver(fit);
    observer.observe(root);
    observer.observe(track);
  } else window.addEventListener("resize", fit);
  reduced.addEventListener("change", fit);

  return {
    select,
    replace(next, id) {
      motion?.cancel();
      for (const button of buttons) observer?.unobserve(button);
      buttons = next;
      active = undefined;
      lens.hidden = true;
      track.replaceChildren(lens, ...buttons);
      for (const button of buttons) observer?.observe(button);
      select(id);
    }
  };
}
