import { config, demoMode } from "./config.js";

export const $ = (selector, parent = document) => parent.querySelector(selector);
export const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
export const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatMoney = cents => brl.format(Number(cents) / 100);
export const cents = amount => Math.round(Number(amount) * 100);

export function el(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    element.setAttribute(key, value === true ? "" : String(value));
  }
  element.append(...children.flat(Infinity).filter(value => value !== null && value !== undefined && value !== false));
  return element;
}

export function safeURL(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

export function localPage(path, params = {}) {
  const url = new URL(path, location.href);
  if (url.protocol === "file:" && url.pathname.endsWith("/")) url.pathname += "index.html";
  if (demoMode) url.searchParams.set("demo", "1");
  const referral = new URLSearchParams(location.search).get("cupom");
  if (referral) url.searchParams.set("cupom", referral);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.protocol === "file:" ? url.href : url.pathname + url.search + url.hash;
}

export function empty(title, description, action, symbol = "✦") {
  return el("div", { class: "empty" },
    el("span", { class: "benefit-icon", "aria-hidden": "true" }, symbol),
    el("h3", {}, title),
    description && el("p", {}, description),
    action
  );
}

export function action(label, listener, classes = "button secondary") {
  const button = el("button", { class: classes, type: "button" }, label);
  button.addEventListener("click", listener);
  return button;
}

export function setNotice(node, message, error = false) {
  node.textContent = message || "";
  node.hidden = !message;
  node.classList.toggle("error", error);
}

export function toast(message, error = false) {
  const target = $("#toasts");
  if (!target) return;
  const item = el("div", { class: "notice toast" + (error ? " error" : "") }, message);
  target.append(item);
  while (target.children.length > 3) target.firstElementChild.remove();
  setTimeout(() => item.remove(), 3600);
}

export async function busy(button, label, work) {
  if (button.disabled) return;
  const original = button.textContent;
  button.disabled = true;
  button.textContent = label;
  button.setAttribute("aria-busy", "true");
  try {
    return await work();
  } finally {
    button.textContent = original;
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

export function bindDialog(dialog) {
  for (const button of $$("[data-close]", dialog)) button.addEventListener("click", () => dialog.close());
  let pointerOutside = false;
  dialog.addEventListener("pointerdown", event => { pointerOutside = event.target === dialog; });
  dialog.addEventListener("click", event => {
    if (pointerOutside && event.target === dialog && !dialog.hasAttribute("data-locked")) dialog.close();
    pointerOutside = false;
  });
  dialog.addEventListener("cancel", event => {
    if (dialog.hasAttribute("data-locked")) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    if (dialog.opener?.isConnected && !document.querySelector("dialog[open]")) dialog.opener.focus();
  });
}

export function showDialog(dialog, opener = document.activeElement) {
  if (dialog.open) return;
  dialog.opener = opener;
  dialog.toggleAttribute("data-keyboard-open", Boolean(opener?.matches(":focus-visible")));
  dialog.showModal();
}

export async function copyText(text, input) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (input) {
      input.focus();
      input.select();
      try { return document.execCommand("copy"); } catch { return false; }
    }
    return false;
  }
}

export const statusLabels = {
  PENDENTE: "Aguardando pagamento",
  COMPROVANTE_ENVIADO: "Pagamento em análise",
  PAGO: "Pagamento aprovado",
  ENTREGUE: "Entregue",
  CANCELADO: "Cancelado",
  REEMBOLSADO: "Reembolsado"
};

export function statusBadge(status) {
  return el("span", { class: "status-badge status-" + (Object.hasOwn(statusLabels, status) ? status : "PENDENTE") },
    Object.hasOwn(statusLabels, status) ? statusLabels[status] : "Status indisponível");
}

export function orderDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function orderItems(items) {
  return el("details", { class: "order-details" }, el("summary", {}, "Itens do pedido"),
    el("div", { class: "summary" },
      ...(items || []).map(item => el("div", { class: "summary-row" },
        el("span", {}, item.quantity + " × " + item.product_name),
        el("strong", {}, formatMoney(cents(item.subtotal)))
      ))
    )
  );
}

export function bindPublicPage(page) {
  for (const link of $$("[data-search-link]")) link.href = localPage("./#catalogo", { buscar: "1" });
  for (const link of $$("[data-home]")) link.href = localPage("./");
  for (const link of $$("[data-catalog-link]")) link.href = localPage("./#catalogo");
  for (const link of $$("[data-orders-link]")) link.href = localPage("pedidos.html");
  for (const link of $$("[data-section-link]")) link.href = localPage("./#" + link.dataset.sectionLink);
  for (const link of $$("[data-account-link]")) link.href = localPage("pedidos.html#conta");
  for (const link of $$("[data-cart-link]")) link.href = localPage("./", { carrinho: "1" });
  for (const link of $$("[data-event-link], [data-events-page]")) link.href = localPage("eventos.html");
  for (const link of $$("[data-legal-link]")) link.href = localPage("legal.html", { pagina: link.dataset.legalLink });
  const current = $(page === "orders" ? ".nav-links [data-orders-link]" : ".nav-links [data-home]");
  current?.setAttribute("aria-current", "page");
  for (const banner of $$("[data-demo]")) banner.hidden = !demoMode;
  const discord = safeURL(config.discordInvite);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.supportEmail) ? config.supportEmail : "";
  for (const group of $$("[data-contact-group]")) group.hidden = !(discord || email);
  for (const link of $$("[data-discord]")) {
    if (discord) {
      link.href = discord;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.hidden = false;
    }
  }
  for (const link of $$("[data-support]")) {
    if (email) {
      link.href = "mailto:" + email;
      link.hidden = false;
    }
  }
  if (config.supportHours && (discord || email)) {
    for (const hours of $$("[data-hours]")) {
      hours.textContent = config.supportHours;
      hours.hidden = false;
    }
  }
}
