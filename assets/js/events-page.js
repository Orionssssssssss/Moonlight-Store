import { $, bindPublicPage, copyText, toast } from "./ui.js";
import { getContent, localData, renderEvents, renderSupplier } from "./content.js";

bindPublicPage("events");

async function showEvents() {
  const content = await getContent().catch(() => localData());
  renderSupplier(content.settings);
  renderEvents(content, event => {
    $("#event-status").textContent = event ? "Veja abaixo a campanha vigente e as condições para participar." : "Nenhum evento está ativo no momento.";
    $("#event-rule").textContent = !event?.discount_percent ? ""
      : event.allow_stack ? "A oferta é aplicada no checkout. Cupons válidos podem ser usados junto com o desconto."
      : "A oferta é aplicada no checkout. Se você usar um cupom válido, vale o maior desconto.";
  });
  $("#event-coupon").addEventListener("click", async event => {
    const code = event.currentTarget.dataset.code;
    if (code) toast(await copyText(code) ? "Cupom copiado." : "Cupom: " + code);
  });
}

showEvents();
