import { isMotionReduced, onMotionChange } from "./motion-preference.js";
const TAU = Math.PI * 2;
const steps = 156;
const strands = 19;
const between = (value, min, max) => Math.max(min, Math.min(max, value));
const wrap = value => ((value % 1) + 1) % 1;

function createStrands() {
  return Array.from({ length: strands }, (_, index) => {
    const phase = index / strands * TAU;
    return Array.from({ length: steps + 1 }, (_, step) => {
      const t = step / steps * TAU;
      const angle = t * 2;
      const loop = t * 3;
      const offset = phase + t * 2;
      const radius = .68 + .26 * Math.cos(loop) + .11 * Math.cos(offset);
      return [radius * Math.cos(angle), radius * Math.sin(angle), .36 * Math.sin(loop) + .10 * Math.sin(offset)];
    });
  });
}

function createStars() {
  let seed = 541;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 67 }, () => [next(), next(), next()]);
}

export function mountHeroNetwork(hero) {
  const stage = hero?.querySelector(".hero-art");
  const canvas = stage?.querySelector("canvas");
  if (!canvas) return;
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) return;

  const curves = createStrands();
  const stars = createStars();
  const pointer = { x: 0, y: 0, strength: 0 };
  const target = { x: 0, y: 0, strength: 0 };
  let width = 0;
  let height = 0;
  let scale = 1;
  let time = 0;
  let previous = 0;
  let frame = 0;
  let visible = true;

  function draw(delta = 0) {
    if (!width || !height) return;
    const response = 1 - Math.exp(-delta * 9);
    for (const axis of ["x", "y", "strength"]) {
      pointer[axis] += (target[axis] - pointer[axis]) * response;
    }
    const tiltX = .65 + pointer.y * .35 + Math.sin(time * .36) * .13;
    const tiltY = -.31 + pointer.x * .52 + Math.cos(time * .27) * .18;
    const tiltZ = -.29 + pointer.x * .16 + Math.sin(time * .19) * .12;
    const cx = Math.cos(tiltX), sx = Math.sin(tiltX);
    const cy = Math.cos(tiltY), sy = Math.sin(tiltY);
    const cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
    const size = Math.min(width * .48, height * .44);
    const centerX = width * .51 + pointer.x * size * .10;
    const centerY = height * .44 + pointer.y * size * .09;

    function project(point) {
      const [x, y, z] = point;
      const py = y * cx - z * sx;
      const depth = y * sx + z * cx;
      const px = x * cy + depth * sy;
      const distance = -x * sy + depth * cy;
      const perspective = 1 + distance * .16;
      return [centerX + (px * cz - py * sz) * size * perspective,
        centerY + (px * sz + py * cz) * size * perspective, distance];
    }

    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);

    for (const [x, y, weight] of stars) {
      const px = x * width + pointer.x * (3 + weight * 8);
      const py = y * height + pointer.y * (3 + weight * 8);
      context.fillStyle = weight > .87 ? "rgba(255,204,110,.52)" : "rgba(150,201,255,.35)";
      context.globalAlpha = .43 + weight * .49;
      context.fillRect(px, py, .65 + weight * 1.3, .65 + weight * 1.3);
    }
    context.globalAlpha = 1;

    // Guide lines frame the knot without creating a closed disc behind it.
    for (let index = 0; index < 3; index++) {
      context.beginPath();
      context.ellipse(centerX, centerY, size * (1.04 + index * .09), size * (.44 + index * .08),
        -.36 + index * .18, Math.PI * (.04 + index * .18), Math.PI * (1.58 + index * .16));
      context.strokeStyle = index === 1 ? "rgba(255,205,118,.21)" : "rgba(132,186,255,.18)";
      context.lineWidth = .72;
      context.setLineDash(index === 2 ? [2, 7] : []);
      context.stroke();
    }
    context.setLineDash([]);

    const ink = context.createLinearGradient(centerX - size, centerY + size * .58,
      centerX + size, centerY - size * .76);
    ink.addColorStop(0, "#244a92");
    ink.addColorStop(.24, "#4f91f2");
    ink.addColorStop(.55, "#abcfff");
    ink.addColorStop(.77, "#ffc45b");
    ink.addColorStop(1, "#ffe6a3");
    context.strokeStyle = ink;
    context.lineJoin = "round";
    context.lineCap = "round";

    for (const [index, curve] of curves.entries()) {
      context.beginPath();
      let depth = 0;
      for (const [step, point] of curve.entries()) {
        const [x, y, z] = project(point);
        if (step === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
        depth += z;
      }
      if (index % 3 === 0) {
        context.globalAlpha = .075;
        context.lineWidth = 5;
        context.stroke();
      }
      context.globalAlpha = .26 + (index % 5) * .105 + depth / steps * .05;
      context.lineWidth = index % 4 === 0 ? 1.45 : .85;
      context.stroke();
    }
    context.globalAlpha = 1;

    for (let index = 0; index < 6; index++) {
      const course = curves[(index * 3 + 2) % strands];
      const progress = wrap(.07 + index * .151 + time * (.022 + (index % 3) * .013) + pointer.x * .07);
      const step = progress * steps;
      const lower = Math.floor(step);
      const point = course[lower].map((value, axis) => value + (course[lower + 1][axis] - value) * (step - lower));
      const [x, y, depth] = project(point);
      const radius = (5 + pointer.strength * 2) * (1 + depth * .27);
      const light = context.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, index % 2 ? "#fff2ca" : "#e0f1ff");
      light.addColorStop(.28, index % 2 ? "#ffd279ba" : "#86c8ffb5");
      light.addColorStop(1, "transparent");
      context.fillStyle = light;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    if (!stage.hasAttribute("data-network-ready")) stage.setAttribute("data-network-ready", "");
  }

  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
    scale = Math.min(window.devicePixelRatio || 1, 1.6, Math.sqrt(1250000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    draw();
  }

  function animate(now) {
    if (now - previous >= 28) {
      const delta = Math.min(.085, (now - previous) / 1000);
      previous = now;
      time += delta;
      draw(delta);
    }
    frame = requestAnimationFrame(animate);
  }

  function sync() {
    const moving = visible && !document.hidden && !isMotionReduced();
    if (moving && !frame) {
      previous = performance.now();
      frame = requestAnimationFrame(animate);
    } else if (!moving) {
      cancelAnimationFrame(frame);
      frame = 0;
      if (isMotionReduced()) {
        Object.assign(pointer, { x: 0, y: 0, strength: 0 });
        Object.assign(target, pointer);
        time = 0;
        draw();
      }
    }
  }

  function resetPointer() {
    Object.assign(target, { x: 0, y: 0, strength: 0 });
  }

  hero.addEventListener("pointermove", event => {
    if (isMotionReduced() || event.pointerType === "touch" || !width || !height) return;
    const box = stage.getBoundingClientRect();
    target.x = between((event.clientX - box.left) / width * 2 - 1, -1, 1);
    target.y = between((event.clientY - box.top) / height * 2 - 1, -1, 1);
    target.strength = 1;
  }, { passive: true });
  hero.addEventListener("pointerleave", resetPointer);
  window.addEventListener("blur", resetPointer);
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(stage);
  else window.addEventListener("resize", resize);
  if ("IntersectionObserver" in window) new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(stage);
  document.addEventListener("visibilitychange", sync);
  onMotionChange(sync);
  resize();
  sync();
}
