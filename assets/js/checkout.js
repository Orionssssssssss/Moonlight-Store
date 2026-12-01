import { config, localEditor, demoMode, simulated } from "./config.js";
import { $, action, bindDialog, busy, cents, copyText, el, formatMoney, localPage, setNotice, showDialog } from "./ui.js";
import { cartRows, completePurchase, quantityLimit } from "./cart.js";
import { getClient, loadScript, storeApi } from "./supabase-client.js";
import { generatePix, pixConfigured } from "./pix.js";

const dialog = $("#checkout-dialog");
const form = $("#checkout-form");
const payment = $("#payment-stage");
const success = $("#success-stage");
const notice = $("#checkout-notice");
const couponField = $("#coupon");
const toggleCoupon = $("#apply-coupon");
const pendingKey = demoMode ? "moonlight-premium-demo-pending-v2"
  : localEditor ? "moonlight-premium-editor-pending-v1" : "moonlight-premium-pending-v2";
const qrScript = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
const allowedImages = new Set(["image/jpeg", "image/png", "image/webp"]);
let order;
let currentQuote;
let appliedCode = "";
let phase = 0;
let expectedSignature = "";
let pending;
let opening = 0;
let eventOffer;

export function setCheckoutEvent(event) {
  eventOffer = event;
  if (dialog.open && phase === 1 && !appliedCode && !dialog.hasAttribute("data-locked")) invalidateQuote();
}

function loadPending() {
  try { return JSON.parse(sessionStorage.getItem(pendingKey) || "null"); }
  catch { return pending; }
}
function savePending(value) {
  pending = value;
  try {
    if (value) sessionStorage.setItem(pendingKey, JSON.stringify(value));
    else sessionStorage.removeItem(pendingKey);
  } catch { /* recuperação em memória */ }
}

function step(number) {
  phase = number;
  form.hidden = number !== 1;
  payment.hidden = number !== 2;
  success.hidden = number !== 3;
  $("#checkout-progress").textContent = ({ 1: "1 de 3 · Dados e resumo", 2: "2 de 3 · Pagamento e comprovante",
    3: "3 de 3 · Acompanhamento" })[number] || "Recuperando pedido…";
  const steps = $("#checkout-steps");
  steps.hidden = !number;
  for (const [index, item] of Array.from(steps.children).entries()) {
    item.toggleAttribute("data-done", index + 1 < number);
    if (index + 1 === number) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  }
  const active = [form, payment, success][number - 1];
  if (active) {
    active.classList.remove("stage-in");
    requestAnimationFrame(() => active.classList.add("stage-in"));
  }
}

function cartInput() {
  return cartRows().map(({ product_id, quantity }) => ({ product_id, quantity }))
    .sort((left, right) => left.product_id.localeCompare(right.product_id));
}

function localQuote() {
  const rows = cartRows().filter(row => row.product);
  const items = rows.map(({ product, quantity }) => ({ quantity, product_name: product.name,
    product_id: product.id, unit_price: product.price, subtotal: cents(product.price) * quantity / 100 }));
  const subtotal = items.reduce((sum, item) => sum + cents(item.subtotal), 0);
  const discount = subtotal > 0 ? Math.min(subtotal - 1, Math.round(subtotal * Number(eventOffer?.discount_percent || 0) / 100)) : 0;
  return { items, subtotal_cents: subtotal, discount_cents: discount, total_cents: subtotal - discount };
}

function line(title, value, className = "summary-row") {
  return el("div", { class: className }, el("span", {}, title), el("strong", {}, value));
}

function renderQuote(quote) {
  $("#checkout-summary").replaceChildren(
    ...(quote.items || []).map(item => line(item.quantity + " × " + item.product_name, formatMoney(cents(item.subtotal)))),
    line("Subtotal", formatMoney(quote.subtotal_cents)),
    quote.discount_cents ? line("Desconto", "− " + formatMoney(quote.discount_cents)) : document.createTextNode(""),
    line("Total", formatMoney(quote.total_cents), "total-row")
  );
}

function invalidateQuote() {
  currentQuote = null;
  expectedSignature = "";
  appliedCode = "";
  toggleCoupon.textContent = "Aplicar";
  renderQuote(localQuote());
}

function matchesQuote(first, second) {
  const comparable = quote => JSON.stringify([quote.subtotal_cents, quote.total_cents,
    quote.items.map(item => [item.product_id, cents(item.unit_price), item.quantity]).sort()]);
  return comparable(first) === comparable(second);
}

async function checkoutUser() {
  const client = await getClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  const user = data.session?.user;
  if (user && !user.is_anonymous && user.email_confirmed_at) return user;
  throw new Error("Entre em Minha conta com um e-mail confirmado para continuar a compra.");
}

async function preparePurchase() {
  if (simulated) return;
  await checkoutUser();
  if (!pixConfigured(config.pix)) throw new Error("O pagamento Pix ainda está sendo configurado.");
}

async function requestQuote(items, coupon) {
  return storeApi("quote", { items, coupon });
}

async function applyCoupon() {
  if (dialog.hasAttribute("data-locked")) return;
  if (appliedCode && couponField.value.trim().toUpperCase() === appliedCode) {
    couponField.value = "";
    invalidateQuote();
    setNotice(notice, "Cupom removido.");
    return;
  }
  const code = couponField.value.trim().toUpperCase();
  if (!code) {
    setNotice(notice, "Informe o código do cupom.", true);
    couponField.focus();
    return;
  }
  await busy(toggleCoupon, "Validando…", async () => {
    lock(true);
    try {
      await preparePurchase();
      const items = cartInput();
      const quote = await requestQuote(items, code);
      currentQuote = quote;
      expectedSignature = JSON.stringify(items);
      appliedCode = code;
      couponField.value = code;
      renderQuote(quote);
      setNotice(notice, "Cupom aplicado.");
    } catch (error) {
      invalidateQuote();
      setNotice(notice, error.message, true);
    } finally {
      lock(false);
    }
  });
  if (appliedCode) toggleCoupon.textContent = "Remover";
}

async function createOrder(event) {
  event.preventDefault();
  if (dialog.hasAttribute("data-locked")) return;
  await busy($("#generate-pix"), "Gerando…", async () => {
    setNotice(notice, "");
    const input = new FormData(form);
    const items = cartInput();
    if (!items.length) {
      setNotice(notice, "Adicione produtos ao carrinho para continuar.", true);
      return;
    }
    if (couponField.value.trim() && couponField.value.trim().toUpperCase() !== appliedCode) {
      setNotice(notice, "Aplique ou remova o código informado antes de continuar.", true);
      couponField.focus();
      return;
    }
    lock(true);
    try {
      if (input.get("terms") !== "on") throw new Error("Leia e aceite os termos para continuar.");
      await preparePurchase();
      const signature = JSON.stringify(items);
      if (!currentQuote || expectedSignature !== signature) {
        const previous = currentQuote || localQuote();
        currentQuote = await requestQuote(items, appliedCode);
        expectedSignature = signature;
        renderQuote(currentQuote);
        if (!matchesQuote(previous, currentQuote)) {
          setNotice(notice, "O valor ou os itens mudaram. Revise o resumo e gere o Pix novamente.");
          return;
        }
      }
      const previousAttempt = loadPending();
      const requestId = previousAttempt?.signature === signature && previousAttempt?.coupon === appliedCode
        ? previousAttempt.requestId : crypto.randomUUID();
      savePending({ requestId, signature, coupon: appliedCode });
      const response = await storeApi("create", { items, coupon: appliedCode, fingerprint: currentQuote.fingerprint,
        request_id: requestId, accepted_terms: true, name: String(input.get("name")).trim(), email: String(input.get("email")).trim(),
        discord: String(input.get("discord")).trim() });
      if (response.changed) {
        currentQuote = response.quote;
        savePending(null);
        renderQuote(currentQuote);
        setNotice(notice, "O valor ou os itens mudaram. Revise o resumo e gere o Pix novamente.");
        return;
      }
      savePending({ requestId, number: response.number, signature, coupon: appliedCode });
      await presentOrder(response);
    } catch (error) {
      setNotice(notice, error.message, true);
    } finally {
      lock(false);
    }
  });
}

function lock(active) {
  dialog.toggleAttribute("data-locked", active);
  $("[data-close]", dialog).disabled = active;
}

async function presentOrder(value) {
  order = value;
  if (order.status !== "PENDENTE") {
    if (order.status === "CANCELADO" || order.status === "REEMBOLSADO") {
      savePending(null);
      phase = 0;
      step(0);
      setNotice(notice, (order.status === "REEMBOLSADO" ? "Este pedido foi reembolsado." : "Este pedido foi cancelado.")
        + " Consulte o histórico na página Meus pedidos.");
      return;
    }
    await completeOrder();
    return;
  }
  step(2);
  $("#pix-total").textContent = formatMoney(order.total_cents);
  $("#pix-recipient").textContent = (simulated ? "Pagamento simulado" : "Recebedor: " + config.pix.merchantName) + " · Pedido #" + order.number;
  $("#receipt-file").value = "";
  setNotice($("#receipt-details"), "");
  const receipt = $("#receipt-form");
  receipt.hidden = !simulated;
  const qr = $("#pix-qr");
  qr.replaceChildren();
  qr.hidden = simulated;
  $("#pix-code").value = "";
  $("#pix-code-wrap").hidden = simulated;
  if (simulated) {
    setNotice(notice, "Demonstração. Selecione uma imagem de teste para simular o envio.");
    return;
  }
  const activeNumber = order.number;
  try {
    const payload = generatePix(config.pix, Number(order.total_cents), order.txid);
    $("#pix-code").value = payload;
    receipt.hidden = false;
    qr.textContent = "Gerando QR Code…";
    await loadScript(qrScript, () => typeof window.QRCode === "function",
      "sha384-3zSEDfvllQohrq0PHL1fOXJuC/jSOO34H46t6UQfobFOmxE5BpjjaIJY5F2/bMnU");
    if (order?.number !== activeNumber || phase !== 2) return;
    qr.replaceChildren();
    new window.QRCode(qr, { text: payload, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M });
  } catch {
    if (order?.number !== activeNumber || phase !== 2 || !dialog.open) return;
    qr.replaceChildren();
    qr.hidden = true;
    const available = Boolean($("#pix-code").value);
    $("#pix-code-wrap").hidden = !available;
    setNotice(notice, available ? "QR Code indisponível. Você pode usar o Pix Copia e Cola." : "O código Pix está indisponível.", true);
    if (!available) notice.append(" ", action("Tentar novamente", () => presentOrder(order)));
  }
}

async function completeOrder() {
  step(3);
  if (!order.code && !simulated) {
    try { order.code = (await storeApi("code", { number: order.number })).code; } catch { /* o pedido continua disponível na sua sessão */ }
  }
  const details = [line("Número do pedido", "#" + order.number)];
  if (order.code) details.push(line("Código privado", order.code));
  if (!order.code) details.push(action("Gerar código privado", async event => {
    if (!confirm("Se já houver um código, ele será invalidado. Gerar outro?")) return;
    await busy(event.currentTarget, "Gerando…", async () => {
      try {
        order.code = (await storeApi("code", { number: order.number, rotate: true })).code;
        await completeOrder();
      } catch (error) {
        setNotice(notice, error.message, true);
      }
    });
  }));
  $("#follow-details").replaceChildren(...details);
  $("#follow-order").href = localPage("pedidos.html", { busca: order.number });
  $("#copy-order").hidden = !order.code;
  completePurchase(order.items || [], order.id);
  savePending(null);
  $("#success-title").focus();
}

async function sendReceipt(event) {
  event.preventDefault();
  const file = $("#receipt-file").files[0];
  if (!file || !allowedImages.has(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024) {
    setNotice(notice, "Selecione uma imagem JPG, PNG ou WebP de até 5 MB.", true);
    return;
  }
  await busy($("#submit-receipt"), "Enviando…", async () => {
    lock(true);
    setNotice(notice, "");
    try {
      order = { ...order, ...await storeApi("receipt", { number: order.number, file }) };
      await completeOrder();
    } catch (error) {
      setNotice(notice, error.message, true);
    } finally {
      lock(false);
    }
  });
}

export async function openCheckout(opener, number) {
  if (dialog.open) return;
  const generation = ++opening;
  setNotice(notice, "");
  step(0);
  order = null;
  $("#pix-code").value = "";
  showDialog(dialog, opener);
  const previous = loadPending();
  if (number || previous) {
    try {
      const found = await storeApi("resume", { number: number || previous?.number, request_id: previous?.requestId });
      if (!dialog.open || generation !== opening) return;
      if (found) {
        savePending({ ...previous, number: found.number, requestId: found.request_id || previous?.requestId });
        await presentOrder(found);
        return;
      }
    } catch (error) {
      if (!dialog.open || generation !== opening) return;
      setNotice(notice, error.message, true);
      const retry = action("Tentar novamente", () => {
        dialog.close();
        openCheckout(opener, number);
      });
      notice.append(" ", retry);
      if (error.status === 401 || error.status === 404) {
        notice.append(" ", action("Voltar ao catálogo", () => {
          savePending(null);
          const url = new URL(location.href);
          url.searchParams.delete("retomar");
          history.replaceState(null, "", url);
          dialog.close();
        }));
      }
      return;
    }
  }
  if (!dialog.open || generation !== opening) return;
  step(1);
  const referral = new URLSearchParams(location.search).get("cupom") || "";
  couponField.value = /^[A-Za-z0-9_-]{1,40}$/.test(referral) ? referral.toUpperCase() : "";
  invalidateQuote();
  const items = cartRows();
  if (!items.length || items.some(row => !row.product || row.quantity > quantityLimit(row.product))) {
    setNotice(notice, "Revise os produtos e as quantidades no seu carrinho.", true);
    $("#generate-pix").disabled = true;
  } else {
    $("#generate-pix").disabled = false;
  }
  try {
    if (!simulated) {
      const user = await checkoutUser();
      if (dialog.open && generation === opening) {
        if (!$("#customer-email").value) $("#customer-email").value = user.email || "";
        if (!$("#customer-name").value) $("#customer-name").value = user.user_metadata?.full_name || "";
      }
    }
  }
  catch (error) {
    if (dialog.open && generation === opening) setNotice(notice, error.message, true);
  }
}

export function initCheckout() {
  bindDialog(dialog);
  form.addEventListener("submit", createOrder);
  $("#receipt-form").addEventListener("submit", sendReceipt);
  $("#receipt-file").addEventListener("change", event => {
    const file = event.currentTarget.files[0];
    setNotice($("#receipt-details"), file ? "Selecionado: " + file.name : "");
  });
  toggleCoupon.addEventListener("click", applyCoupon);
  couponField.addEventListener("input", () => {
    if (appliedCode && couponField.value.trim().toUpperCase() !== appliedCode) {
      invalidateQuote();
      setNotice(notice, "O cupom mudou. Aplique o novo código.");
    }
  });
  $("#copy-pix").addEventListener("click", async () => {
    const input = $("#pix-code");
    const copied = input.value && await copyText(input.value, input);
    setNotice(notice, copied ? "Código Pix copiado." : "Selecione e copie o código Pix.", !copied);
  });
  $("#copy-order").addEventListener("click", async () => {
    if (!order?.code) return;
    const copied = await copyText("Pedido #" + order.number + " · Código privado: " + order.code);
    setNotice(notice, copied ? "Dados copiados." : "Selecione o código acima para copiar.", !copied);
  });
  const later = action("Continuar mais tarde", () => {
    savePending(null);
    location.href = localPage("pedidos.html", { busca: order.number });
  }, "link-button");
  payment.append(later);
  const resumeNumber = new URLSearchParams(location.search).get("retomar");
  if (/^[0-9]{1,18}$/.test(resumeNumber || "")) openCheckout($("#open-cart"), resumeNumber);
  window.addEventListener("cartUpdated", () => {
    if (dialog.open && phase === 1 && !dialog.hasAttribute("data-locked")) {
      const oldCode = appliedCode;
      invalidateQuote();
      if (oldCode) setNotice(notice, "O carrinho mudou. Aplique o cupom novamente.");
    }
  });
}


