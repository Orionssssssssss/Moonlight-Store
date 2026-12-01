(()=>{var q=matchMedia("(prefers-reduced-motion: reduce)"),j="moonlight-motion-v1",oe="moonlight:motion-change",g=()=>q.matches||document.documentElement.dataset.motion==="off";function O(e){q.addEventListener("change",e),window.addEventListener(oe,e)}function ne(){let e=!1;try{e=localStorage.getItem(j)==="off"}catch{}let n=document.querySelector(".footer-end"),r=n&&document.createElement("button");function t(){e?document.documentElement.dataset.motion="off":delete document.documentElement.dataset.motion,r&&(r.setAttribute("aria-pressed",String(g())),r.title=q.matches?"Seu dispositivo j\xE1 reduz anima\xE7\xF5es":"",r.disabled=q.matches),window.dispatchEvent(new Event(oe))}r&&(r.type="button",r.className="motion-setting",r.textContent="Reduzir anima\xE7\xF5es",r.addEventListener("click",()=>{e=!e;try{localStorage.setItem(j,e?"off":"on")}catch{}t()}),n.insertBefore(r,n.querySelector("a"))),q.addEventListener("change",t),window.addEventListener("storage",c=>{c.key===j&&(e=c.newValue==="off",t())}),t()}var le=`
  attribute vec2 aPosition;
  void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`,fe=`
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
`;function ie(e,n,r){let t=e.createShader(n);return t?(e.shaderSource(t,r),e.compileShader(t),e.getShaderParameter(t,e.COMPILE_STATUS)?t:(e.deleteShader(t),null)):null}function re(e){let n=e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.HIGH_FLOAT),r=ie(e,e.VERTEX_SHADER,le),t=ie(e,e.FRAGMENT_SHADER,"precision "+(n?.precision?"highp":"mediump")+` float;
`+fe),c=e.createProgram(),p=e.createBuffer();if(r&&t&&c&&p&&(e.attachShader(c,r),e.attachShader(c,t),e.linkProgram(c)),r&&e.deleteShader(r),t&&e.deleteShader(t),!c||!p||!e.getProgramParameter(c,e.LINK_STATUS))return c&&e.deleteProgram(c),p&&e.deleteBuffer(p),null;e.useProgram(c),e.bindBuffer(e.ARRAY_BUFFER,p),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);let l=e.getAttribLocation(c,"aPosition");e.enableVertexAttribArray(l),e.vertexAttribPointer(l,2,e.FLOAT,!1,0,0);let f=Object.fromEntries(["Resolution","Time","Pointer","Hover","Touch","TouchAge","Motion","Shadow","Body","Fold","Light","Gold"].map(s=>[s,e.getUniformLocation(c,"u"+s)]));return{palette(s){for(let a of["Shadow","Body","Fold","Light","Gold"])e.uniform3fv(f[a],s[a])},size(s,a){e.viewport(0,0,s,a),e.uniform2f(f.Resolution,s,a)},draw(s,a,y,x,b){e.uniform1f(f.Time,s),e.uniform2f(f.Pointer,a.x,a.y),e.uniform1f(f.Hover,b?a.hover:0),e.uniform2f(f.Touch,y.x,y.y),e.uniform1f(f.TouchAge,x),e.uniform1f(f.Motion,b?1:0),e.drawArrays(e.TRIANGLES,0,3)}}}function U(e,n){let r=/^#[0-9a-f]{6}$/i.test(e.trim())?e.trim():n;return[1,3,5].map(t=>parseInt(r.slice(t,t+2),16)/255)}var X=(e,n,r)=>e.map((t,c)=>t+(n[c]-t)*r);function ae(e){let n=e?.querySelector(".silk-canvas");if(!n)return;let r;try{r=n.getContext("webgl",{alpha:!1,antialias:!1,depth:!1,stencil:!1,powerPreference:"low-power"})}catch{return}if(!r)return;let t=re(r);if(!t)return;let c={x:0,y:0,hover:0},p={x:0,y:0,hover:0},l={x:0,y:0,time:-1e5},f={width:0,height:0},s=!0,a=0,y=0,x=12,b;function w(o){if(!t||!f.width)return;if(b){let M=A(b);M&&Object.assign(p,M,{hover:1}),b=void 0}let d=Math.max(0,Math.min(.12,(o-y)/1e3));y=o;let P=1-Math.exp(-d*11);for(let M of["x","y","hover"])c[M]+=(p[M]-c[M])*P;g()||(x+=d*.55);let R=Math.min(5,(o-l.time)/1e3);t.draw(x,c,l,R,!g()),e.hasAttribute("data-silk-ready")||e.setAttribute("data-silk-ready","")}function i(){if(!t)return;let o=n.clientWidth,d=n.clientHeight;if(!o||!d)return;let P=o<650?3e5:58e4,R=Math.min(window.devicePixelRatio||1,1.25,Math.sqrt(P/(o*d)));n.width=Math.max(1,Math.round(o*R)),n.height=Math.max(1,Math.round(d*R)),f={width:o,height:d},t.size(n.width,n.height),w(performance.now())}function m(){if(!t)return;let o=getComputedStyle(e),d=U(o.getPropertyValue("--ink"),"#080e1b"),P=U(o.getPropertyValue("--blue"),"#8bc5ff"),R=U(o.getPropertyValue("--brand-gold"),"#ffc74f"),M=X(d,[0,0,0],.2);t.palette({Shadow:M,Body:X(M,P,.14),Fold:X(M,P,.37),Light:X(P,[1,1,1],.17),Gold:R}),w(performance.now())}function v(o){o-y>=31&&w(o),a=requestAnimationFrame(v)}function h(){let o=t&&s&&!document.hidden&&!g();o&&!a?(y=performance.now(),a=requestAnimationFrame(v)):o||(cancelAnimationFrame(a),a=0,s&&!document.hidden&&w(performance.now()))}function A(o){let d=n.getBoundingClientRect();return!d.height||!d.width?null:{x:(o.clientX-d.left-d.width/2)/d.height,y:(d.top+d.height/2-o.clientY)/d.height}}document.addEventListener("pointermove",o=>{g()||o.pointerType==="touch"||(b={clientX:o.clientX,clientY:o.clientY})},{passive:!0});function L(){b=void 0,p.hover=0}document.addEventListener("pointerout",o=>{o.relatedTarget||L()},{passive:!0}),window.addEventListener("blur",L),document.addEventListener("pointerdown",o=>{if(g()||!o.isPrimary||o.button!==0)return;let d=A(o);d&&(l={...d,time:performance.now()})},{passive:!0}),typeof ResizeObserver=="function"?new ResizeObserver(i).observe(n):window.addEventListener("resize",i),typeof IntersectionObserver=="function"&&new IntersectionObserver(([o])=>{s=o.isIntersecting,h()}).observe(n),new MutationObserver(m).observe(document.body,{attributes:!0,attributeFilter:["style"]}),document.addEventListener("visibilitychange",h),O(h),n.addEventListener("webglcontextlost",o=>{o.preventDefault(),t=null,cancelAnimationFrame(a),a=0,e.removeAttribute("data-silk-ready")}),n.addEventListener("webglcontextrestored",()=>{t=re(r),t&&(m(),i(),h())}),m(),i(),h()}var se=Math.PI*2,N=156,V=19,ce=(e,n,r)=>Math.max(n,Math.min(r,e)),me=e=>(e%1+1)%1;function he(){return Array.from({length:V},(e,n)=>{let r=n/V*se;return Array.from({length:N+1},(t,c)=>{let p=c/N*se,l=p*2,f=p*3,s=r+p*2,a=.68+.26*Math.cos(f)+.11*Math.cos(s);return[a*Math.cos(l),a*Math.sin(l),.36*Math.sin(f)+.1*Math.sin(s)]})})}function pe(){let e=541,n=()=>(e=Math.imul(e,1664525)+1013904223>>>0,e/4294967296);return Array.from({length:67},()=>[n(),n(),n()])}function de(e){let n=e?.querySelector(".hero-art"),r=n?.querySelector("canvas");if(!r)return;let t=r.getContext("2d",{alpha:!0});if(!t)return;let c=he(),p=pe(),l={x:0,y:0,strength:0},f={x:0,y:0,strength:0},s=0,a=0,y=1,x=0,b=0,w=0,i=!0;function m(o=0){if(!s||!a)return;let d=1-Math.exp(-o*9);for(let u of["x","y","strength"])l[u]+=(f[u]-l[u])*d;let P=.65+l.y*.35+Math.sin(x*.36)*.13,R=-.31+l.x*.52+Math.cos(x*.27)*.18,M=-.29+l.x*.16+Math.sin(x*.19)*.12,W=Math.cos(P),J=Math.sin(P),K=Math.cos(R),Z=Math.sin(R),$=Math.cos(M),Q=Math.sin(M),E=Math.min(s*.48,a*.44),_=s*.51+l.x*E*.1,D=a*.44+l.y*E*.09;function ee(u){let[k,S,F]=u,T=S*W-F*J,I=S*J+F*W,C=k*K+I*Z,z=-k*Z+I*K,G=1+z*.16;return[_+(C*$-T*Q)*E*G,D+(C*Q+T*$)*E*G,z]}t.setTransform(y,0,0,y,0,0),t.clearRect(0,0,s,a);for(let[u,k,S]of p){let F=u*s+l.x*(3+S*8),T=k*a+l.y*(3+S*8);t.fillStyle=S>.87?"rgba(255,204,110,.52)":"rgba(150,201,255,.35)",t.globalAlpha=.43+S*.49,t.fillRect(F,T,.65+S*1.3,.65+S*1.3)}t.globalAlpha=1;for(let u=0;u<3;u++)t.beginPath(),t.ellipse(_,D,E*(1.04+u*.09),E*(.44+u*.08),-.36+u*.18,Math.PI*(.04+u*.18),Math.PI*(1.58+u*.16)),t.strokeStyle=u===1?"rgba(255,205,118,.21)":"rgba(132,186,255,.18)",t.lineWidth=.72,t.setLineDash(u===2?[2,7]:[]),t.stroke();t.setLineDash([]);let B=t.createLinearGradient(_-E,D+E*.58,_+E,D-E*.76);B.addColorStop(0,"#244a92"),B.addColorStop(.24,"#4f91f2"),B.addColorStop(.55,"#abcfff"),B.addColorStop(.77,"#ffc45b"),B.addColorStop(1,"#ffe6a3"),t.strokeStyle=B,t.lineJoin="round",t.lineCap="round";for(let[u,k]of c.entries()){t.beginPath();let S=0;for(let[F,T]of k.entries()){let[I,C,z]=ee(T);F===0?t.moveTo(I,C):t.lineTo(I,C),S+=z}u%3===0&&(t.globalAlpha=.075,t.lineWidth=5,t.stroke()),t.globalAlpha=.26+u%5*.105+S/N*.05,t.lineWidth=u%4===0?1.45:.85,t.stroke()}t.globalAlpha=1;for(let u=0;u<6;u++){let k=c[(u*3+2)%V],F=me(.07+u*.151+x*(.022+u%3*.013)+l.x*.07)*N,T=Math.floor(F),I=k[T].map((te,ue)=>te+(k[T+1][ue]-te)*(F-T)),[C,z,G]=ee(I),H=(5+l.strength*2)*(1+G*.27),Y=t.createRadialGradient(C,z,0,C,z,H);Y.addColorStop(0,u%2?"#fff2ca":"#e0f1ff"),Y.addColorStop(.28,u%2?"#ffd279ba":"#86c8ffb5"),Y.addColorStop(1,"transparent"),t.fillStyle=Y,t.fillRect(C-H,z-H,H*2,H*2)}n.hasAttribute("data-network-ready")||n.setAttribute("data-network-ready","")}function v(){s=n.clientWidth,a=n.clientHeight,!(!s||!a)&&(y=Math.min(window.devicePixelRatio||1,1.6,Math.sqrt(125e4/(s*a))),r.width=Math.max(1,Math.round(s*y)),r.height=Math.max(1,Math.round(a*y)),m())}function h(o){if(o-b>=28){let d=Math.min(.085,(o-b)/1e3);b=o,x+=d,m(d)}w=requestAnimationFrame(h)}function A(){let o=i&&!document.hidden&&!g();o&&!w?(b=performance.now(),w=requestAnimationFrame(h)):o||(cancelAnimationFrame(w),w=0,g()&&(Object.assign(l,{x:0,y:0,strength:0}),Object.assign(f,l),x=0,m()))}function L(){Object.assign(f,{x:0,y:0,strength:0})}e.addEventListener("pointermove",o=>{if(g()||o.pointerType==="touch"||!s||!a)return;let d=n.getBoundingClientRect();f.x=ce((o.clientX-d.left)/s*2-1,-1,1),f.y=ce((o.clientY-d.top)/a*2-1,-1,1),f.strength=1},{passive:!0}),e.addEventListener("pointerleave",L),window.addEventListener("blur",L),"ResizeObserver"in window?new ResizeObserver(v).observe(n):window.addEventListener("resize",v),"IntersectionObserver"in window&&new IntersectionObserver(([o])=>{i=o.isIntersecting,A()}).observe(n),document.addEventListener("visibilitychange",A),O(A),v(),A()}(()=>{if(!document.body.classList.contains("premium"))return;ne();function e(i,m,v){let h=document.createElement(i);return h.className=m,h.setAttribute("aria-hidden","true"),v&&(h.textContent=v),h}let n=e("div","cinematic-atmosphere"),r=e("div","cinematic-aurora"),t=e("canvas","silk-canvas");n.append(r,t),document.body.prepend(n),ae(n),de(document.querySelector(".premium-hero"));let c=document.querySelector("footer.footer"),p,l;if(c){c.classList.add("cinematic-footer"),p=e("div","cinematic-wordmark","Moonlight");let i=e("div","cinematic-band");l=e("div","cinematic-band-text");for(let m=0;m<10;m++)l.append(e("span","","Produtos digitais\u3000\u2726\u3000 Solu\xE7\xF5es para Discord\u3000\u2726\u3000 Sites sob medida\u3000\u2726\u3000"));i.append(l),c.prepend(p,i)}document.addEventListener("pointermove",i=>{g()||i.pointerType==="touch"||n.hasAttribute("data-silk-ready")||(n.style.setProperty("--silk-fallback-x",i.clientX+"px"),n.style.setProperty("--silk-fallback-y",i.clientY+"px"),n.setAttribute("data-silk-pointer",""))},{passive:!0}),document.addEventListener("pointerout",i=>{i.relatedTarget||n.removeAttribute("data-silk-pointer")},{passive:!0}),window.addEventListener("blur",()=>n.removeAttribute("data-silk-pointer"));let f=matchMedia("(hover: hover) and (pointer: fine)"),s=0,a;function y(){if(s=0,g())return;let i=document.documentElement.clientHeight,m=document.documentElement.scrollHeight-i,v=m>0?Math.min(1,Math.max(0,window.scrollY/m)):0;if(r.style.setProperty("--aurora-slide",(v*16-7).toFixed(2)+"vw"),r.style.setProperty("--aurora-drift",(v*32-13).toFixed(2)+"vh"),c&&i){let h=c.getBoundingClientRect(),A=Math.max(0,i-h.top),L=Math.min(1,A/Math.min(h.height||i,i));p.style.setProperty("--wordmark-drift",((1-L)*98).toFixed(1)+"px"),l.style.setProperty("--band-drift",(-L*288).toFixed(1)+"px")}}function x(){!g()&&!s&&(s=requestAnimationFrame(y))}let b=document.querySelectorAll(["main .section-heading","main .studio-copy","main .help-intro","main .page-heading","main .product-purchase","footer.footer .footer-grid > div"].join(", "));function w(){if(a?.disconnect(),g()){s&&cancelAnimationFrame(s),s=0;return}if("IntersectionObserver"in window){a=new IntersectionObserver(i=>{for(let{target:m,isIntersecting:v}of i)v&&(a.unobserve(m),m.matches(":focus-within")||(m.dataset.cinematicEnter=""))},{threshold:.15});for(let i of b)i.hasAttribute("data-cinematic-enter")||a.observe(i)}x()}for(let i of document.querySelectorAll(".hero-message .button, .studio-copy .button, .footer-end > a")){let m=function(){i.style.removeProperty("--magnet-x"),i.style.removeProperty("--magnet-y")};i.classList.add("cinematic-magnetic"),i.addEventListener("pointermove",v=>{if(v.pointerType==="touch"||!f.matches||g())return;let h=i.getBoundingClientRect(),A=getComputedStyle(i).translate.split(" "),L=parseFloat(A[0])||0,o=parseFloat(A[1])||0,d=Math.max(-5,Math.min(5,(v.clientX-h.left+L-h.width/2)*.09)),P=Math.max(-4,Math.min(4,(v.clientY-h.top+o-h.height/2)*.14));i.style.setProperty("--magnet-x",d.toFixed(1)+"px"),i.style.setProperty("--magnet-y",P.toFixed(1)+"px")},{passive:!0}),i.addEventListener("pointerleave",m),i.addEventListener("blur",m),O(m)}window.addEventListener("scroll",x,{passive:!0}),window.addEventListener("resize",x),O(w),w()})();})();
