// language: JavaScript (ESM), file: assets/js/verify-page.js
// Página oculta de verificação: recebe ?code=...&state=... do Discord,
// chama a Edge Function discord-verify e renderiza o resultado.

import { config } from "./config.js";
import { mountSilkBackground } from "./silk-background.js";
import { isMotionReduced } from "./motion-preference.js";

const EDGE_FUNCTION = `${config.supabaseUrl}/functions/v1/discord-verify`;
const STORE_ORIGIN = new URL(config.supabaseUrl).origin;

// DOM refs (preenchidas no init())
let loading, success, errorCard, stepsOl, fill, progressLabel, progressPct, sub, countdownEl, ringBar, retryBtn, noscriptLink;

function bindDOM() {
  loading = document.getElementById("mv-loading");
  success = document.getElementById("mv-success");
  errorCard = document.getElementById("mv-error");
  stepsOl = document.getElementById("mv-steps");
  fill = document.getElementById("mv-fill");
  progressLabel = document.getElementById("mv-progress-label");
  progressPct = document.getElementById("mv-progress-pct");
  sub = document.getElementById("mv-loading-sub");
  countdownEl = document.getElementById("mv-countdown");
  ringBar = document.querySelector(".mv-ring .bar");
  retryBtn = document.getElementById("mv-retry");
  noscriptLink = document.getElementById("mv-noscript-link");
}

// Estado dos steps
const STEPS = [
  { id: "link", label: "Validando link seguro" },
  { id: "tls", label: "Conexão criptografada" },
  { id: "oauth", label: "Autorização Discord" },
  { id: "protect", label: "Proteções da conta" },
  { id: "go", label: "Finalizando" },
];

function renderSteps(state) {
  stepsOl.innerHTML = "";
  for (const step of STEPS) {
    const li = document.createElement("li");
    li.className = "mv-step";
    li.dataset.state = step.id === state ? "active" : STEPS.indexOf(step) < STEPS.indexOf(STEPS.find(s => s.id === state)) ? "done" : "";
    li.innerHTML = `<span class="mv-step-dot"><svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9.59 9.59z" fill="currentColor"/></svg></span>${step.label}`;
    stepsOl.append(li);
  }
}

function setProgress(pct, label) {
  fill.style.width = `${Math.max(6, pct)}%`;
  fill.parentElement.setAttribute("aria-valuenow", pct);
  progressPct.textContent = `${pct}%`;
  if (label) progressLabel.textContent = label;
}

function show(el) {
  [loading, success, errorCard].forEach(x => x.hidden = true);
  el.hidden = false;
}

function msToTime(ms) {
  const s = Math.ceil(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function avatarUrl(user) {
  if (!user?.avatar) {
    const index = user?.id ? Number((BigInt(user.id) >> 22n) % 6n) : 0;
    return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
  }
  const ext = user.avatar.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=256`;
}

function serverIconUrl(guild) {
  if (!guild?.icon) return "";
  const ext = guild.icon.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.${ext}?size=64`;
}

async function callEdgeFunction(code, state) {
  const response = await fetch(EDGE_FUNCTION, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "origin": location.origin,
    },
    body: JSON.stringify({ code, state }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.message || `HTTP ${response.status}`);
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

function fillSuccess(data) {
  document.getElementById("mv-brand").textContent = data.guild?.name || "Moonlight Store";
  const av = document.getElementById("mv-avatar");
  av.src = avatarUrl(data.profile);
  av.alt = data.profile.username;
  document.getElementById("mv-name").textContent = data.profile.displayName || data.profile.username;
  document.getElementById("mv-handle").textContent = `@${data.profile.username}`;
  document.getElementById("mv-pill").hidden = false;
  document.getElementById("mv-verified-at").textContent = formatDate(data.verifiedAt);
  document.getElementById("mv-guild-count").textContent = `${data.guildCount || 0} servidor${(data.guildCount || 0) !== 1 ? "es" : ""}`;

  const srvIcon = document.getElementById("mv-server-icon");
  if (data.guild?.icon) {
    srvIcon.innerHTML = `<img src="${serverIconUrl(data.guild)}" alt="">`;
  } else {
    const name = data.guild?.name || "?";
    srvIcon.textContent = name.slice(0, 2).toUpperCase();
  }
  document.getElementById("mv-server-name").querySelector("span").textContent = data.guild?.name || "Servidor";

  const roleEl = document.getElementById("mv-role");
  roleEl.querySelector("span").textContent = data.roleName || "Membro Verificado";
  roleEl.classList.toggle("off", !data.roleName);

  const joinBtn = document.getElementById("mv-join");
  joinBtn.href = `https://discord.com/channels/${data.guild?.id}`;
  const configBtn = document.getElementById("mv-config");
  configBtn.href = "https://discord.com/settings/connections";

  // Countdown 10s -> redirect
  let remaining = 10;
  countdownEl.textContent = remaining;
  const circumference = 2 * Math.PI * 9.9;
  ringBar.style.strokeDasharray = circumference;
  ringBar.style.strokeDashoffset = circumference;

  const tick = setInterval(() => {
    remaining--;
    countdownEl.textContent = remaining;
    const offset = circumference * (1 - remaining / 10);
    ringBar.style.strokeDashoffset = offset;
    if (remaining <= 0) {
      clearInterval(tick);
      window.location.href = joinBtn.href;
    }
  }, 1000);
}

function fillError(err) {
  document.getElementById("mv-error-title").textContent = err.title || "Algo deu errado";
  document.getElementById("mv-error-message").textContent = err.message || "Não foi possível concluir a verificação.";
  document.getElementById("mv-error-hint").innerHTML = `<strong>Dica:</strong> ${err.hint || "Tente novamente clicando no botão de verificação no servidor."}`;
  retryBtn.onclick = () => window.location.reload();
}

async function init() {
  bindDOM();
  // Fundo silk
  const stage = document.querySelector(".mv-atmos");
  if (stage) {
    stage.style.setProperty("--ink", "#080e1b");
    stage.style.setProperty("--blue", "#8bc5ff");
    stage.style.setProperty("--brand-gold", "#ffc74f");
    mountSilkBackground(stage);
  }

  // No-script link: direct to Discord authorize (state param preserved)
  const params = new URLSearchParams(location.search);
  if (noscriptLink) {
    const state = params.get("state");
    if (state) {
      const clientId = config.verify?.discordClientId || "";
      noscriptLink.href = `https://discord.com/oauth2/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(`${location.origin}/verificar.html`)}&response_type=code&scope=identify%20email%20guilds%20guilds.join&state=${encodeURIComponent(state)}&prompt=consent`;
    }
  }

  const code = params.get("code");
  const state = params.get("state");
  const errParam = params.get("error");

  if (errParam) {
    show(errorCard);
    fillError({ title: "Autorização cancelada", message: "Você cancelou a autorização no Discord.", hint: "Clique novamente no botão de verificação no servidor." });
    return;
  }

  if (!code || !state) {
    show(errorCard);
    fillError({ title: "Parâmetros ausentes", message: "Esta página deve ser acessada via redirecionamento do Discord.", hint: "Volte ao servidor e clique em Verificar." });
    return;
  }

  show(loading);
  renderSteps("link");
  setProgress(10, "Iniciando");
  sub.textContent = "Validando link seguro...";

  // Simular progresso visual enquanto aguarda edge function
  const progressSequence = [
    { step: "tls", pct: 25, label: "Conexão criptografada" },
    { step: "oauth", pct: 50, label: "Autorização Discord" },
    { step: "protect", pct: 75, label: "Proteções da conta" },
    { step: "go", pct: 95, label: "Finalizando" },
  ];

  const progressPromise = (async () => {
    for (const { step, pct, label } of progressSequence) {
      await new Promise(r => setTimeout(r, 350));
      renderSteps(step);
      setProgress(pct, label);
      sub.textContent = label;
    }
  })();

  try {
    const data = await callEdgeFunction(code, state);
    await progressPromise;
    renderSteps("go");
    setProgress(100, "Concluído");
    sub.textContent = "Redirecionando...";
    await new Promise(r => setTimeout(r, 300));
    show(success);
    fillSuccess(data);
  } catch (e) {
    await progressPromise;
    show(errorCard);
    const status = e?.status;
    let title = "Erro na verificação";
    let message = e?.message || "Não foi possível concluir agora.";
    let hint = "Tente novamente em alguns instantes.";
    if (status === 400) { title = "Link inválido"; message = "Este link de verificação é inválido ou malformado."; hint = "Gere um novo link clicando no botão no servidor."; }
    else if (status === 401) { title = "Autorização expirada"; message = "O código de autorização expirou."; hint = "Inicie a verificação novamente no servidor."; }
    else if (status === 403) { title = "Acesso negado"; message = "Esta autorização não pertence à sua conta ou a verificação está desativada."; }
    else if (status === 409) { title = "Já usado ou não está no servidor"; message = "Este link já foi usado ou você ainda não entrou no servidor."; hint = "Se já verificou, o cargo será aplicado automaticamente."; }
    else if (status === 410) { title = "Link expirado"; message = "Este link expirou por segurança (15 min)."; hint = "Clique novamente em Verificar no servidor."; }
    else if (status === 429) { title = "Muitas tentativas"; message = "Limite de tentativas excedido."; hint = "Aguarde alguns minutos antes de tentar novamente."; }
    fillError({ title, message, hint });
  }
}

document.addEventListener("DOMContentLoaded", init);