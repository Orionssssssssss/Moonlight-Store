import { $, bindDialog, el, formatMoney, cents, showDialog } from "./ui.js";
import { productFamilies, productPage, startingProduct } from "./product-data.js";

export const searchText = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const searchTokens = value => searchText(value).trim().split(/\s+/).filter(Boolean);

export function setupCatalogSearch({ browse, pickCategory, context }) {
  const dialog = $("#quick-search");
  const trigger = $("#open-search");
  const input = $("#quick-search-input");
  const options = $("#quick-search-options");
  const status = $("#quick-search-status");
  const form = $("#quick-search-form");
  let index = [];
  let results = [];
  let selected = -1;
  let ready = false;
  let unavailable = false;

  bindDialog(dialog);

  function select(index) {
    selected = index;
    for (const [number, option] of Array.from(options.children).entries()) {
      option.setAttribute("aria-selected", String(number === selected));
    }
    const current = options.children[selected];
    if (current) {
      input.setAttribute("aria-activedescendant", current.id);
      current.scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  }

  function redraw() {
    const terms = searchTokens(input.value);
    results = index
      .map(entry => ({
        entry,
        score: terms.reduce((score, word) => {
          if (score < 0 || !entry.text.includes(word)) return -1;
          return score + (entry.titleText.startsWith(word) ? 4 : entry.titleText.includes(word) ? 2 : 1);
        }, 0)
      }))
      .filter(({ score }) => score >= 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, 7)
      .map(({ entry }) => entry);

    options.hidden = results.length === 0;
    input.setAttribute("aria-expanded", String(!options.hidden));
    options.replaceChildren(...results.map((entry, position) => el("li", {
      id: "quick-option-" + position, role: "option", "aria-selected": "false", "data-position": position
    },
    el("span", { class: "quick-result-type" }, entry.type),
    el("strong", {}, entry.title),
    el("span", { class: "quick-result-detail" }, entry.detail),
    el("span", { class: "quick-result-arrow", "aria-hidden": "true" }, "↗")
    )));
    select(-1);
    if (unavailable) status.textContent = "Catálogo indisponível. Abra a vitrine para tentar novamente.";
    else if (!ready) status.textContent = "Carregando o catálogo…";
    else if (!terms.length) status.textContent = results.length ? "Explore categorias e produtos" : "Busque no catálogo";
    else if (!results.length) status.textContent = "Nenhuma sugestão. Tente outro termo.";
    else status.textContent = results.length === 1 ? "1 sugestão" : results.length + " sugestões";
  }

  function choose(position) {
    const entry = results[position];
    if (!entry) return;
    if (entry.product) {
      const catalogContext = context();
      if (input.value.trim()) {
        catalogContext.q = input.value.trim();
        delete catalogContext.categoria;
      }
      location.assign(productPage(entry.product, entry.variation, catalogContext));
    } else {
      dialog.opener = null;
      dialog.close();
      pickCategory(entry.category);
    }
  }

  function open() {
    if (document.querySelector("dialog[open]")) return;
    input.value = "";
    redraw();
    showDialog(dialog, trigger);
    input.focus();
  }

  trigger.hidden = false;
  trigger.addEventListener("click", open);
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      open();
    }
  });

  input.addEventListener("input", redraw);
  input.addEventListener("keydown", event => {
    if (!["ArrowDown", "ArrowUp"].includes(event.key) || !results.length) return;
    event.preventDefault();
    const direction = event.key === "ArrowDown" ? 1 : -1;
    select(selected < 0 ? (direction > 0 ? 0 : results.length - 1) :
      (selected + direction + results.length) % results.length);
  });
  options.addEventListener("mousedown", event => {
    if (event.target.closest("[data-position]")) event.preventDefault();
  });
  options.addEventListener("click", event => {
    const row = event.target.closest("[data-position]");
    if (row) choose(Number(row.dataset.position));
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (selected >= 0) return choose(selected);
    dialog.opener = null;
    dialog.close();
    browse(input.value.trim());
  });

  return function setIndex(categories, products, { failed = false } = {}) {
    const makeEntry = (entry, text) => ({
      ...entry, titleText: searchText(entry.title), text: searchText(text)
    });
    index = [
      ...categories.map(category => makeEntry({
        type: "Categoria", title: category.name, detail: category.description || "", category: category.id
      }, [category.name, category.description].join(" "))),
      ...productFamilies(products).map(group => {
        const [product] = group;
        const variation = startingProduct(group);
        const detail = variation.delivery_mode === "ticket" ? "Sob orçamento" : formatMoney(cents(variation.price));
        return makeEntry({
          type: "Produto", title: product.name, detail, product, variation: group.length > 1 ? variation : undefined
        }, [product.name, ...group.flatMap(item => [item.variant_label, item.description])].join(" "));
      })
    ];
    ready = true;
    unavailable = failed;
    if (dialog.open) redraw();
  };
}
