import { $, $$, copyText, el, toast } from "./ui.js";
import { getContent, localData, publicLink, renderEvents, renderSupplier } from "./content.js";

function renderShortcuts(cards) {
  const shortcuts = $("#hero-shortcuts");
  const active = cards.filter(card => card.active).sort((a, b) => a.sort_order - b.sort_order);
  shortcuts.replaceChildren(...active.map(card => {
    const href = publicLink(card.link);
    const external = href.startsWith("https:");
    return el(href ? "a" : "div", {
      class: "hero-shortcut", href: href || undefined,
      target: external ? "_blank" : null, rel: external ? "noopener noreferrer" : null
    }, el("span", { "aria-hidden": "true" }, card.icon || "✦"),
    el("span", {}, el("strong", {}, card.name), card.description && el("small", {}, card.description)));
  }));
  shortcuts.hidden = !active.length;
}

export async function setupLanding(changed) {
  let content;
  try { content = await getContent(); }
  catch { content = localData(); }
  const intro = $("#hero-intro");
  if (content.settings.intro) intro.textContent = content.settings.intro;
  const slogan = $("#store-slogan");
  slogan.textContent = content.settings.slogan || "";
  slogan.hidden = !content.settings.slogan;
  renderShortcuts(content.cards);
  renderSupplier(content.settings);
  renderEvents(content, changed);

  $("#event-coupon").addEventListener("click", async event => {
    const code = event.currentTarget.dataset.code;
    if (code) toast(await copyText(code) ? "Cupom copiado." : "Cupom: " + code);
  });
  for (const link of $$("[data-ticket]")) link.href = publicLink("ticket");
}

