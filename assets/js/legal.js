import { $, bindPublicPage, el, localPage } from "./ui.js";
import { applyTheme, getContent, localData, renderLegal, renderSupplier } from "./content.js";

bindPublicPage("legal");

async function showLegal() {
  const requested = new URLSearchParams(location.search).get("pagina") || "termos";
  const content = await getContent().catch(() => localData());
  applyTheme(content.settings);
  renderSupplier(content.settings);
  const documents = content.legal.length ? content.legal : localData().legal;
  const article = documents.find(entry => entry.id === requested) || documents[0];
  document.title = article.title + " | Moonlight Store";
  $("#legal-title").textContent = article.title;
  $("#legal-nav").replaceChildren(...documents.map(entry => el("a", {
    class: "pill", href: localPage("legal.html", { pagina: entry.id }), "aria-current": entry.id === article.id ? "page" : null
  }, entry.title)));
  renderLegal($("#legal-copy"), article);
}

showLegal();
