import { isMotionReduced, onMotionChange } from "./motion-preference.js";
// The domain-warped cloth and mesh are adapted from the supplied SilkMeshShaderHero.
const vertexSource = `
  attribute vec2 aPosition;
  void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

const fragmentSource = `
  uniform vec2 uResolution;
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uHover;
  uniform vec2 uTouch;
  uniform float uTouchAge;
  uniform float uMotion;
  uniform vec3 uShadow;
  uniform vec3 uBody;
  uniform vec3 uFold;
  uniform vec3 uLight;
  uniform vec3 uGold;

  float silk(vec2 point, float time) {
    vec2 warp = point * 2.1;
    for (int i = 1; i < 7; i++) {
      float iteration = float(i);
      warp += vec2(
        .62 / iteration * sin(iteration * warp.y * .85 + time * .32 + iteration * 1.7),
        .5 / iteration * cos(iteration * warp.x * .75 - time * .26 + iteration * .9)
      );
    }
    return .5 + .5 * sin(warp.x * 1.9 + warp.y * 1.2);
  }

  float grain(vec2 pixel) {
    vec2 p = fract(pixel * vec2(.123, .456));
    p += dot(p, p + 19.19);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec2 point = (gl_FragCoord.xy - .5 * uResolution) / uResolution.y;
    vec2 fromPointer = point - uPointer;
    point += fromPointer * .33 * exp(-dot(fromPointer, fromPointer) * 6.0) * uHover;

    vec2 fromTouch = point - uTouch;
    float touchDistance = length(fromTouch);
    float waveFront = uTouchAge * .7;
    float wave = sin(touchDistance * 27.0 - uTouchAge * 12.0)
      * exp(-uTouchAge * 1.65) * (1.0 - smoothstep(.035, .27, abs(touchDistance - waveFront)));
    point += fromTouch / max(touchDistance, .001) * wave * .031 * uMotion;

    float surface = silk(point, uTime);
    vec2 epsilon = vec2(.004, 0.0);
    vec2 slopes = vec2(silk(point + epsilon.xy, uTime), silk(point + epsilon.yx, uTime)) - surface;
    vec3 normal = normalize(vec3(-slopes * 64.0, 1.0));
    vec3 light = normalize(vec3(-.45, .6, .75));
    float diffuse = max(0.0, dot(normal, light));
    float reflection = pow(max(0.0, reflect(-light, normal).z), 18.0);

    vec3 color = mix(uShadow, uBody, smoothstep(.04, .88, surface));
    color = mix(color, uFold, smoothstep(.28, 1.0, diffuse) * .82);
    color = mix(color, uShadow, (1.0 - smoothstep(0.0, .45, diffuse)) * .42);
    float warm = smoothstep(.52, .93, .63 * uv.x + .26 * surface + .11 * (1.0 - uv.y));
    color += mix(uLight, uGold, warm * .71) * reflection * .33;
    color += mix(uLight, uGold, warm * .48) * (.085 * uHover * exp(-dot(fromPointer, fromPointer) * 10.0));

    vec2 cell = abs(fract((point + slopes * .83 + normal.xy * .047) * 17.0) - .5);
    float mesh = 1.0 - smoothstep(.008, .052, min(cell.x, cell.y));
    float meshLight = (.43 + .57 * (1.0 - smoothstep(.04, .88, uv.y))) * (.24 + .76 * diffuse);
    color = mix(color, uLight, mesh * meshLight * .14);

    vec2 ringCenter = vec2(uResolution.x / uResolution.y * .36, -.14);
    float distanceToRings = length(point - ringCenter);
    for (int i = 0; i < 3; i++) {
      float phase = fract(uTime * .15 + float(i) / 3.0);
      float ring = 1.0 - smoothstep(.001, .005, abs(distanceToRings - phase * .88));
      color += mix(uLight, uGold, .52) * ring * (1.0 - phase) * smoothstep(0.0, .12, phase) * .11 * uMotion;
    }
    float ripple = 1.0 - smoothstep(.003, .028, abs(touchDistance - waveFront));
    color += mix(uLight, uGold, .66) * ripple * exp(-uTouchAge * 1.75) * .32 * uMotion;

    float edge = smoothstep(.27, .89, length((uv - .5) * vec2(1.16, 1.35)));
    color = mix(color, uShadow, edge * .55);
    color += (grain(gl_FragCoord.xy) - .5) * .014;
    gl_FragColor = vec4(color, 1.0);
  }
`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function createRenderer(gl) {
  const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER,
    "precision " + (precision?.precision ? "highp" : "mediump") + " float;\n" + fragmentSource);
  const program = gl.createProgram();
  const positions = gl.createBuffer();
  if (vertex && fragment && program && positions) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
  }
  if (vertex) gl.deleteShader(vertex);
  if (fragment) gl.deleteShader(fragment);
  if (!program || !positions || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (program) gl.deleteProgram(program);
    if (positions) gl.deleteBuffer(positions);
    return null;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, positions);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const attribute = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(attribute);
  gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);

  const uniforms = Object.fromEntries(["Resolution", "Time", "Pointer", "Hover", "Touch", "TouchAge",
    "Motion", "Shadow", "Body", "Fold", "Light", "Gold"].map(name => [name, gl.getUniformLocation(program, "u" + name)]));

  return {
    palette(colors) {
      for (const name of ["Shadow", "Body", "Fold", "Light", "Gold"]) gl.uniform3fv(uniforms[name], colors[name]);
    },
    size(width, height) {
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uniforms.Resolution, width, height);
    },
    draw(time, pointer, touch, touchAge, animate) {
      gl.uniform1f(uniforms.Time, time);
      gl.uniform2f(uniforms.Pointer, pointer.x, pointer.y);
      gl.uniform1f(uniforms.Hover, animate ? pointer.hover : 0);
      gl.uniform2f(uniforms.Touch, touch.x, touch.y);
      gl.uniform1f(uniforms.TouchAge, touchAge);
      gl.uniform1f(uniforms.Motion, animate ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
}

function rgb(value, fallback) {
  const hex = /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : fallback;
  return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
}

const mix = (a, b, strength) => a.map((value, i) => value + (b[i] - value) * strength);

export function mountSilkBackground(stage) {
  const canvas = stage?.querySelector(".silk-canvas");
  if (!canvas) return;
  let gl;
  try {
    gl = canvas.getContext("webgl", {
      alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power"
    });
  } catch { return; }
  if (!gl) return;

  let renderer = createRenderer(gl);
  if (!renderer) return;

  const pointer = { x: 0, y: 0, hover: 0 };
  const target = { x: 0, y: 0, hover: 0 };
  let touch = { x: 0, y: 0, time: -100000 };
  let dimensions = { width: 0, height: 0 };
  let onScreen = true;
  let frame = 0;
  let previous = 0;
  let time = 12;
  let pendingPointer;

  function draw(now) {
    if (!renderer || !dimensions.width) return;
    if (pendingPointer) {
      const position = point(pendingPointer);
      if (position) Object.assign(target, position, { hover: 1 });
      pendingPointer = undefined;
    }
    const delta = Math.max(0, Math.min(.12, (now - previous) / 1000));
    previous = now;
    const weight = 1 - Math.exp(-delta * 11);
    for (const key of ["x", "y", "hover"]) pointer[key] += (target[key] - pointer[key]) * weight;
    if (!isMotionReduced()) time += delta * .55;

    const age = Math.min(5, (now - touch.time) / 1000);
    renderer.draw(time, pointer, touch, age, !isMotionReduced());
    if (!stage.hasAttribute("data-silk-ready")) stage.setAttribute("data-silk-ready", "");
  }

  function resize() {
    if (!renderer) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    // Bound the pixel budget on high-density and large screens.
    const pixelBudget = width < 650 ? 300000 : 580000;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.25, Math.sqrt(pixelBudget / (width * height)));
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    dimensions = { width, height };
    renderer.size(canvas.width, canvas.height);
    draw(performance.now());
  }

  function updatePalette() {
    if (!renderer) return;
    const styles = getComputedStyle(stage);
    const base = rgb(styles.getPropertyValue("--ink"), "#080e1b");
    const blue = rgb(styles.getPropertyValue("--blue"), "#8bc5ff");
    const gold = rgb(styles.getPropertyValue("--brand-gold"), "#ffc74f");
    const shadow = mix(base, [0, 0, 0], .2);
    renderer.palette({ Shadow: shadow, Body: mix(shadow, blue, .14),
      Fold: mix(shadow, blue, .37), Light: mix(blue, [1, 1, 1], .17), Gold: gold });
    draw(performance.now());
  }

  function animate(now) {
    if (now - previous >= 31) draw(now);
    frame = requestAnimationFrame(animate);
  }

  function sync() {
    const shouldAnimate = renderer && onScreen && !document.hidden && !isMotionReduced();
    if (shouldAnimate && !frame) {
      previous = performance.now();
      frame = requestAnimationFrame(animate);
    } else if (!shouldAnimate) {
      cancelAnimationFrame(frame);
      frame = 0;
      if (onScreen && !document.hidden) draw(performance.now());
    }
  }

  function point(event) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.height || !bounds.width) return null;
    return {
      x: (event.clientX - bounds.left - bounds.width / 2) / bounds.height,
      y: (bounds.top + bounds.height / 2 - event.clientY) / bounds.height
    };
  }

  document.addEventListener("pointermove", event => {
    if (isMotionReduced() || event.pointerType === "touch") return;
    pendingPointer = { clientX: event.clientX, clientY: event.clientY };
  }, { passive: true });
  function resetPointer() {
    pendingPointer = undefined;
    target.hover = 0;
  }
  document.addEventListener("pointerout", event => {
    if (!event.relatedTarget) resetPointer();
  }, { passive: true });
  window.addEventListener("blur", resetPointer);
  document.addEventListener("pointerdown", event => {
    if (isMotionReduced() || !event.isPrimary || event.button !== 0) return;
    const position = point(event);
    if (position) touch = { ...position, time: performance.now() };
  }, { passive: true });

  if (typeof ResizeObserver === "function") new ResizeObserver(resize).observe(canvas);
  else window.addEventListener("resize", resize);
  if (typeof IntersectionObserver === "function") new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    sync();
  }).observe(canvas);
  new MutationObserver(updatePalette).observe(document.body, { attributes: true, attributeFilter: ["style"] });
  document.addEventListener("visibilitychange", sync);
  onMotionChange(sync);
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    renderer = null;
    cancelAnimationFrame(frame);
    frame = 0;
    stage.removeAttribute("data-silk-ready");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    renderer = createRenderer(gl);
    if (!renderer) return;
    updatePalette();
    resize();
    sync();
  });
  updatePalette();
  resize();
  sync();
}
