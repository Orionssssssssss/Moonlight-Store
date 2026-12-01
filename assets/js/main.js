import { config, simulated } from "./config.js";
import { accountConfigured, catalog, configured, getAccountClient } from "./supabase-client.js";
import { $, $$, action, bindDialog, bindPublicPage, cents, el, empty, formatMoney, localPage, showDialog, toast } from "./ui.js";
import { addProduct, applyCatalog, cartRows, changeQuantity, quantityLimit } from "./cart.js";
import { catalogContext, productFamilies, productPage, startingProduct } from "./product-data.js";
import { searchText, searchTokens, setupCatalogSearch } from "./catalog-search.js";
import { initCheckout, openCheckout, setCheckoutEvent } from "./checkout.js";

import { catalogImage, localData } from "./content.js";
import { setupLanding } from "./landing.js";
import { setupReviews } from "./product-reviews.js";
import { isMotionReduced } from "./motion-preference.js";

const reviews = setupReviews();
const categoryList = $("#categories");
const productsList = $("#products");
const filters = $("#filters");
const noResults = $("#catalog-state");
const search = $("#search");
const sort = $("#sort");
const results = $("#results-count");
const clearCatalog = $("#clear-catalog");
const cartDialog = $("#cart-dialog");
const cartTrigger = $("#open-cart");
const palette = ["#ffc74f", "#8bc5ff", "#acbdf6", "#e2e9f8"];
const ornaments = ["✦", "◇", "⌁", "⚡"];
const productOrder = new Map();
let categories = [];
let products = [];
let category = "";
let loaded = false;
let firstCatalogPaint = true;

const cardEntrance = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!target.isConnected || isIntersecting) cardEntrance.unobserve(target);
    if (isIntersecting && !isMotionReduced()) target.dataset.catalogEnter = "";
  }
}, { threshold: .12 }) : null;

const updateQuickIndex = setupCatalogSearch({
  context: getCatalogState,
  browse(query) {
    search.value = query;
    setCategory("", { scroll: true });
    ($("#catalogo .catalog-bar").hidden ? $("#catalog-title") : search).focus({ preventScroll: true });
  },
  pickCategory(id) {
    search.value = "";
    setCategory(id, { scroll: true, focusPill: true });
  }
});

const categoryFor = product => categories.find(item => item.id === product.category_id);
const artwork = item => {
  const index = categories.indexOf(item);
  return { tone: palette[Math.max(index, 0) % palette.length], icon: item?.icon || ornaments[Math.max(index, 0) % ornaments.length] };
};

function getCatalogState() {
  return Object.fromEntries(Object.entries({
    categoria: categories.find(item => item.id === category)?.slug,
    q: search.value.trim(),
    ordem: sort.value === "featured" ? "" : sort.value
  }).filter(([, value]) => value));
}

function writeCatalogState() {
  const url = new URL(location.href);
  if (url.protocol === "file:") return;
  const state = getCatalogState();
  for (const key of ["categoria", "q", "ordem"]) {
    const value = state[key];
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href !== location.href) history.replaceState(null, "", url);
}

function setCategory(id, { scroll = false, focusPill = false, animate = false } = {}) {
  category = id;
  writeCatalogState();
  for (const element of $$("[data-category]")) element.setAttribute("aria-pressed", String(element.dataset.category === category));
  renderProducts();
  if (focusPill) filters.querySelector("button[aria-pressed=true]")?.focus({ preventScroll: true });
  if (scroll) $("#catalogo").scrollIntoView({ block: "start", behavior: animate ? "auto" : "instant" });
}

function renderCategories() {
  $("#categorias").hidden = !categories.length;
  $("#all-categories").hidden = !categories.length;
  categoryList.replaceChildren(...categories.map(item => {
    const visual = artwork(item);
    const button = el("button", { type: "button", class: "category", "data-category": item.id, "aria-pressed": String(item.id === category) },
      el("span", { class: "category-icon", "aria-hidden": "true" }, visual.icon),
      el("span", {}, el("b", {}, item.name), item.description && el("small", {}, item.description))
    );
    button.style.setProperty("--tone", visual.tone);
    button.addEventListener("click", event => setCategory(item.id, { scroll: true, focusPill: true, animate: event.detail > 0 }));
    return button;
  }));
  filters.hidden = !categories.length;
  const filterOptions = [{ id: "", name: "Todos", icon: "◈" }, ...categories];
  const buttons = filterOptions.map(item => {
    const button = el("button", {
      type: "button", class: "pill", "data-category": item.id,
      "aria-pressed": String(category === item.id)
    }, el("span", { "aria-hidden": "true" }, artwork(item).icon),
    el("span", {}, item.name));
    button.addEventListener("click", event => setCategory(item.id, { animate: event.detail > 0 }));
    return button;
  });
  filters.replaceChildren(...buttons);
}

function productCard(options) {
  const product = options[0];
  const starting = startingProduct(options);
  const group = categoryFor(product);
  const visual = artwork(group);
  const art = el("div", { class: "product-art" }, el("span", { class: "product-symbol", "aria-hidden": "true" }, visual.icon));
  art.style.setProperty("--tone", visual.tone);
  const url = catalogImage(product.image_url);
  if (url) {
    const image = el("img", { src: url, width: 640, height: 360, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
    image.addEventListener("error", () => image.remove());
    art.append(image);
  }
  if (product.badge) art.append(el("span", { class: "product-badge" }, product.badge));
  if (starting.delivery_mode === "automatic") art.append(el("span", { class: "product-delivery-tag", title: "Entrega automática", "aria-label": "Entrega automática" }, "ϟ"));
  const ticket = starting.delivery_mode === "ticket";
  const amount = cents(starting.price);
  return el("article", { class: "product" },
    el("a", { class: "product-link", href: productPage(product, options.length > 1 ? starting : null, getCatalogState()) },
      art, el("div", { class: "product-info" },
        el("p", { class: "card-category" }, group?.name || "Produto digital"),
        el("h3", {}, product.name),
        el("span", { class: "card-delivery" }, ticket ? "Orçamento no Discord" : starting.stock === 0 ? "Esgotado" : starting.delivery_mode === "automatic" ? "Automática após aprovação" : "Entrega manual"),
        el("div", { class: "card-price" },
          options.length > 1 && !ticket && el("span", { class: "card-price-label" }, "A partir de"),
          el("strong", {}, ticket && !amount ? "Sob orçamento" : formatMoney(amount)),
          !ticket && el("span", { class: "card-price-pix" }, "no Pix")
        ),
        el("span", { class: "card-details", "aria-hidden": "true" }, "Ver detalhes ", el("span", {}, "↗"))
      )
    ));
}

function renderProducts() {
  if (!loaded) return;
  const tokens = searchTokens(search.value);
  const visible = productFamilies(products).filter(options => {
    if (category && options[0].category_id !== category) return false;
    if (!tokens.length) return true;
    const haystack = searchText([categoryFor(options[0])?.name, ...options.flatMap(product =>
      [product.name, product.description, product.variant_label])].join(" "));
    return tokens.every(term => haystack.includes(term));
  });
  if (sort.value === "low" || sort.value === "high") {
    const direction = sort.value === "high" ? -1 : 1;
    visible.sort((a, b) => {
      const first = startingProduct(a), second = startingProduct(b);
      const byMode = Number(first.delivery_mode === "ticket") - Number(second.delivery_mode === "ticket");
      return byMode || direction * (Number(first.price) - Number(second.price));
    });
  }
  if (sort.value === "name") visible.sort((a, b) => a[0].name.localeCompare(b[0].name, "pt-BR"));
  if (sort.value === "featured") visible.sort((a, b) => Number(Boolean(b[0].is_featured)) - Number(Boolean(a[0].is_featured))
    || productOrder.get(a[0].id) - productOrder.get(b[0].id));
  results.textContent = products.length ? (visible.length === 1 ? "1 produto" : visible.length + " produtos") : "";
  clearCatalog.hidden = !products.length || !visible.length || (!category && !tokens.length && sort.value === "featured");
  cardEntrance?.disconnect();
  const cards = visible.map(productCard);
  productsList.replaceChildren(...cards);
  if (firstCatalogPaint && cards.length) {
    firstCatalogPaint = false;
    cards.slice(0, 6).forEach((card, index) => {
      card.style.setProperty("--catalog-stagger", (index % 3) * 55 + "ms");
      cardEntrance?.observe(card);
    });
  }
  noResults.replaceChildren();
  if (!visible.length) {
    const clear = action("Limpar filtros", resetCatalog);
    noResults.append(products.length
      ? empty("Nenhum produto encontrado", "Tente outro termo ou escolha uma categoria diferente.", clear)
      : empty("Os primeiros produtos chegam em breve", "Enquanto o catálogo é preparado, converse com a equipe no Discord sobre soluções sob medida.", el("a", { class: "button secondary", href: config.ticketUrl, target: "_blank", rel: "noopener noreferrer" }, "Abrir um ticket")));
  }
}

function resetCatalog() {
  search.value = "";
  sort.value = "featured";
  setCategory("");
  search.focus();
}

async function loadCatalog() {
  productsList.setAttribute("aria-busy", "true");
  productsList.replaceChildren(...Array.from({ length: 4 }, () => el("div", { class: "skeleton", "aria-hidden": "true" })));
  noResults.replaceChildren();
  try {
    ({ categories, products } = configured || simulated ? await catalog() : localData());
    products.forEach((product, index) => productOrder.set(product.id, index));
    const params = new URLSearchParams(location.search);
    const state = catalogContext(params);
    category = categories.find(item => item.slug === state.categoria)?.id || "";
    search.value = state.q || "";
    sort.value = state.ordem || "featured";
    loaded = true;
    $("#catalogo .catalog-bar").hidden = products.length === 0;
    $("#sort-control").hidden = products.length < 2;
    applyCatalog(products);
    reviews.setProducts(products);
    updateQuickIndex(categories, products);
    renderCategories();
    renderProducts();
    openProductAction(params);
  } catch {
    updateQuickIndex([], [], { failed: true });
    $("#categorias").hidden = true;
    $("#catalogo .catalog-bar").hidden = true;
    filters.hidden = true;
    clearCatalog.hidden = true;
    productsList.replaceChildren();
    noResults.replaceChildren(empty("Não foi possível carregar o catálogo", "Verifique a conexão e tente novamente.",
      action("Tentar novamente", loadCatalog)));
  } finally {
    productsList.setAttribute("aria-busy", "false");
  }
}

function labeledQuantity(label, listener, text, disabled = false) {
  const button = action(text, listener, "icon-button");
  button.setAttribute("aria-label", label);
  button.disabled = disabled;
  return button;
}

function openProductAction(params) {
  const purchase = params.get("comprar");
  if (params.get("carrinho") !== "1" && !purchase) return;
  const url = new URL(location.href);
  url.searchParams.delete("comprar");
  url.searchParams.delete("carrinho");
  if (url.protocol !== "file:") history.replaceState(null, "", url);
  if (!purchase) {
    showDialog(cartDialog, cartTrigger);
  } else if ((configured || simulated) && products.some(product => product.id === purchase) && addProduct(purchase)) {
    openCheckout(cartTrigger);
  } else {
    toast("Esta opção está indisponível para compra.", true);
  }
}

function cartItem({ product, quantity, product_id: id }) {
  const name = product?.name || (loaded ? "Produto indisponível" : "Produto no carrinho");
  const remove = action("Remover", () => update(0, "Remover " + name), "link-button");
  remove.setAttribute("aria-label", "Remover " + name);
  const update = (value, label) => {
    if (!changeQuantity(id, value)) return;
    const item = [...$("#cart-items").children].find(node => node.dataset.cartId === id);
    const next = $$("button", item || $("#cart-items")).find(button => button.getAttribute("aria-label") === label && !button.disabled);
    (next || item?.querySelector("button:not(:disabled)") || $("#cart-items button"))?.focus();
  };
  const row = el("article", { class: "cart-item", "data-cart-id": id },
    el("div", { class: "cart-row" }, el("h3", {}, name),
      product && el("strong", { class: "gold" }, formatMoney(cents(product.price) * quantity))),
    el("div", { class: "cart-row" },
      product && el("div", { class: "qty-controls" },
        labeledQuantity("Diminuir quantidade de " + name, () => update(quantity - 1, "Diminuir quantidade de " + name), "−"),
        el("span", {}, String(quantity)),
        labeledQuantity("Aumentar quantidade de " + name, () => update(quantity + 1, "Aumentar quantidade de " + name), "+", quantity >= quantityLimit(product))),
      remove)
  );
  return row;
}

function renderCart() {
  const rows = cartRows();
  const count = rows.reduce((sum, row) => sum + row.quantity, 0);
  $("#cart-count").textContent = String(count);
  cartTrigger.setAttribute("aria-label", "Carrinho, " + count + (count === 1 ? " item" : " itens"));
  $("#cart-description").textContent = count + (count === 1 ? " item" : " itens");
  $("#cart-summary").hidden = count === 0;
  const total = rows.reduce((sum, row) => sum + (row.product ? cents(row.product.price) * row.quantity : 0), 0);
  $("#cart-total").textContent = formatMoney(total);
  $("#open-checkout").disabled = rows.some(row => !row.product || row.quantity > quantityLimit(row.product));
  $("#cart-items").replaceChildren(...rows.map(cartItem));
  if (!count) $("#cart-items").append(empty("Seu carrinho está vazio", "Explore o catálogo e adicione os produtos que você quer comprar.",
    action("Ver produtos", () => { cartDialog.close(); $("#catalogo").scrollIntoView({ block: "start" }); }, "button primary"), "◇"));
}

bindPublicPage("shop");
bindDialog(cartDialog);

initCheckout();
cartTrigger.addEventListener("click", () => showDialog(cartDialog, cartTrigger));
$("#open-checkout").addEventListener("click", () => {
  cartDialog.close();
  openCheckout(cartTrigger);
});

async function updateAdminLink() {
  const link = $("#admin-link");
  if (!link || !accountConfigured) return;
  const client = await getAccountClient();
  let revision = 0;
  client.auth.onAuthStateChange((_event, session) => {
    const current = ++revision;
    const user = session?.user;
    if (!user || user.is_anonymous || user.app_metadata?.store_role !== "admin") {
      link.hidden = true;
      return;
    }
    // Make the server check outside the auth callback, after the SDK releases its lock.
    setTimeout(async () => {
      try {
        const { data, error } = await client.auth.getUser(session.access_token);
        if (current === revision) {
          link.hidden = Boolean(error || !data.user || data.user.is_anonymous
            || data.user.app_metadata?.store_role !== "admin");
        }
      } catch {
        if (current === revision) link.hidden = true;
      }
    }, 0);
  });
}

updateAdminLink().catch(() => { /* Keep the admin shortcut hidden if auth is unavailable. */ });

$("#all-categories").addEventListener("click", event => {
  search.value = "";
  setCategory("", { scroll: true, focusPill: true, animate: event.detail > 0 });
});
$("#search-form").addEventListener("submit", event => {
  event.preventDefault();
  $("#catalogo").scrollIntoView({ block: "start" });
});
function updateResults() {
  writeCatalogState();
  renderProducts();
}
search.addEventListener("input", updateResults);
sort.addEventListener("change", updateResults);
clearCatalog.addEventListener("click", resetCatalog);
window.addEventListener("cartUpdated", renderCart);
renderCart();
loadCatalog();
setupLanding(setCheckoutEvent);
const initialUrl = new URL(location.href);
if (initialUrl.searchParams.get("buscar") === "1") {
  initialUrl.searchParams.delete("buscar");
  if (initialUrl.protocol !== "file:") history.replaceState(null, "", initialUrl);
  $("#open-search").click();
}
