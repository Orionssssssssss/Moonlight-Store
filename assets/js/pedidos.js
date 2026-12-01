import { getContent, localData, renderSupplier } from "./content.js";
import { $, action, bindPublicPage, busy, cents, el, empty, formatMoney, localPage, orderDate, orderItems, safeURL, statusBadge } from "./ui.js";
import { isMotionReduced } from "./motion-preference.js";
import { storeApi } from "./supabase-client.js";
import { initAccount } from "./account.js";
import { config, simulated } from "./config.js";
import { readPreviewFile } from "./editor-local.js";

const form = $("#order-search");
const result = $("#order-result");
const numberInput = $("#order-number");
const button = $("button[type=submit]", form);

const nextSteps = {
  PENDENTE: "Aguardando o pagamento e o envio do comprovante.",
  COMPROVANTE_ENVIADO: "A equipe está conferindo o pagamento.",
  PAGO: "Pagamento aprovado. Acompanhe aqui a atualização da entrega.",
  ENTREGUE: "A equipe registrou a entrega do seu pedido.",
  CANCELADO: "O pedido foi cancelado.",
  REEMBOLSADO: "O pedido foi reembolsado."
};

const milestones = [
  ["PENDENTE", "Pagamento"],
  ["COMPROVANTE_ENVIADO", "Conferência"],
  ["PAGO", "Aprovação"],
  ["ENTREGUE", "Entrega"]
];

function orderTimeline(status) {
  const current = milestones.findIndex(([key]) => key === status);
  if (current < 0) return null;
  return el("ol", { class: "order-timeline", "aria-label": "Etapas do pedido" },
    ...milestones.map(([, label], index) =>
      el("li", {
        "data-stage": index < current || status === "ENTREGUE" ? "done" : index === current ? "active" : "pending",
        "aria-current": index === current ? "step" : null
      }, el("span", { class: "timeline-dot", "aria-hidden": "true" }, index < current || status === "ENTREGUE" ? "✓" : String(index + 1)),
      el("span", {}, label))));
}

function render(order) {
  const attach = safeURL(order.receipt_link);
  const delivery = (order.items || []).filter(item => item.delivery_available || (simulated && item.delivery_path && ["PAGO", "ENTREGUE"].includes(order.status)));
  const card = el("article", { class: "order-card stack stage-in" },
    el("div", { class: "order-head" }, el("h2", { tabindex: "-1" }, "Pedido #" + order.number), statusBadge(order.status)),
    el("p", { class: "muted" }, orderDate(order.created_at)),
    el("p", {}, nextSteps[order.status] || "Acompanhe aqui as atualizações do seu pedido."),
    orderTimeline(order.status),
    orderItems(order.items),
    el("div", { class: "total-row" }, el("span", {}, "Total"), el("strong", {}, formatMoney(order.total_cents ?? cents(order.total)))),
    order.status === "PENDENTE" && order.can_resume && el("a", { class: "button primary", href: localPage("./", { retomar: order.number }) }, "Retomar pagamento")
  );
  for (const item of delivery) {
    const download = action("Baixar " + item.product_name, () => busy(download, "Preparando download…", async () => {
      try {
        const data = await storeApi("download", {
          number: order.number, item_id: item.id, product_id: item.product_id, code: $("#order-code").value.trim()
        });
        if (simulated && data.preview_path) {
          const file = await readPreviewFile(data.preview_path);
          if (!file) throw new Error("Arquivo indisponível.");
          const url = URL.createObjectURL(file);
          el("a", { href: url, download: file.name }).click();
          setTimeout(() => URL.revokeObjectURL(url), 30000);
        } else {
          const url = safeURL(data.url);
          if (!url) throw new Error("Arquivo indisponível.");
          location.assign(url);
        }
      } catch (error) { card.append(el("p", { class: "notice error", role: "alert" }, error.message)); }
    }));
    card.append(download);
  }
  if (order.status === "CANCELADO") {
    if (order.cancel_reason) card.append(el("p", { class: "muted" }, order.cancel_reason));
    card.append(el("a", { class: "button secondary", href: config.ticketUrl, target: "_blank", rel: "noopener noreferrer" }, "Falar com suporte"));
  }
  if (attach) card.append(el("a", { class: "button secondary", href: attach, target: "_blank", rel: "noopener noreferrer" }, "Ver comprovante"));
  if (order.can_resume && ["COMPROVANTE_ENVIADO", "PAGO", "ENTREGUE"].includes(order.status)) {
    const codeButton = action("Gerar novo código de consulta", async () => {
      if (!confirm("Gerar um código novo invalida o anterior. Continuar?")) return;
      await busy(codeButton, "Gerando…", async () => {
        try {
          const value = await storeApi("code", { number: order.number, rotate: true });
          card.append(el("p", { class: "notice", role: "status" }, "Novo código privado: " + value.code));
        } catch (error) {
          card.append(el("p", { class: "notice error", role: "alert" }, error.message));
        }
      });
    });
    card.append(codeButton);
  }
  if (["PENDENTE", "COMPROVANTE_ENVIADO", "PAGO"].includes(order.status)) {
    const refresh = action("Atualizar status", async () => {
      await lookup();
      (result.querySelector("[data-refresh-order]") || result.querySelector("h2"))?.focus({ preventScroll: true });
    }, "link-button");
    refresh.dataset.refreshOrder = "";
    card.append(refresh);
  }
  result.replaceChildren(card);
}

async function lookup() {
  const number = numberInput.value.trim();
  const code = $("#order-code").value.trim();
  if (!/^[0-9]{1,18}$/.test(number)) return;
  await busy(button, "Buscando…", async () => {
    result.setAttribute("aria-busy", "true");
    result.replaceChildren(el("div", { class: "skeleton", "aria-label": "Carregando pedido", style: "min-height: 220px" }));
    try {
      render(await storeApi("lookup", { number, code }));
    } catch (error) {
      result.replaceChildren(error.status === 404
        ? empty("Pedido não encontrado", "Confira o número e o código privado.", action("Revisar dados", () => numberInput.focus()))
        : empty("Consulta indisponível", error.message, action("Tentar novamente", lookup)));
    } finally {
      result.setAttribute("aria-busy", "false");
    }
  });
}

bindPublicPage("orders");
getContent().then(content => renderSupplier(content.settings)).catch(() => renderSupplier(localData().settings));
initAccount(number => {
  numberInput.value = number;
  $("#order-code").value = "";
  lookup();
  form.scrollIntoView({ block: "start", behavior: isMotionReduced() ? "instant" : "smooth" });
});
form.addEventListener("submit", event => { event.preventDefault(); lookup(); });
const supplied = new URLSearchParams(location.search).get("busca");
if (/^[0-9]{1,18}$/.test(supplied || "")) {
  numberInput.value = supplied;
  lookup();
} else {
  result.append(empty("Acompanhe sua compra", "Informe o número que aparece no checkout. Se estiver usando outro navegador, inclua o código privado.", null, "◎"));
}

