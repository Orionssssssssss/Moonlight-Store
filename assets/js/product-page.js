import { config, simulated } from "./config.js";
import { catalog, configured } from "./supabase-client.js";
import { catalogImage, localData, applyTheme, currentEvent, getContent, renderSupplier } from "./content.js";
import { addProduct, applyCatalog, quantityLimit, readCart } from "./cart.js";
import { catalogContext, productFamilies, productPage, productSlug, startingProduct } from "./product-data.js";
import { $, action, bindPublicPage, cents, el, formatMoney, localPage, toast } from "./ui.js";

const params = new URLSearchParams(location.search);
const modes = { automatic: "Automática após aprovação", manual: "Manual", ticket: "Por ticket no Discord" };

function shopLink(options) {
  const referral = params.get("cupom");
  return localPage("./", referral ? { ...options, cupom: referral } : options);
}

function updateCart() {
  const count = readCart().reduce((sum, item) => sum + item.quantity, 0);
  $("#product-cart-count").textContent = count;
  $("#product-cart").setAttribute("aria-label", "Carrinho, " + count + (count === 1 ? " item" : " itens"));
}

function priceText(product) {
  const amount = cents(product.price);
  return product.delivery_mode === "ticket" && !amount ? "Sob orçamento" : formatMoney(amount);
}

function stockText(product) {
  if (product.delivery_mode === "ticket") return "Sob consulta";
  if (product.stock === 0) return "Esgotado";
  if (product.stock > 0) return product.stock + " em estoque";
  return "Disponível";
}

function renderImage(product, fallback, category) {
  const root = $("#product-image");
  const cover = catalogImage(product.image_url) || catalogImage(fallback.image_url);
  const mark = el("span", { class: "product-emblem", "aria-hidden": "true" },
    el("span", { class: "product-symbol" }, category?.icon || "✦"));
  root.replaceChildren(mark);
  if (cover) {
    const image = el("img", { src: cover, alt: "", decoding: "async", referrerpolicy: "no-referrer" });
    image.addEventListener("error", () => image.remove());
    root.append(image);
  }
  if (product.badge) root.append(el("span", { class: "product-badge" }, product.badge));
}

function renderSelection(product, base, category, campaign) {
  renderImage(product, base, category);
  const mode = product.delivery_mode || "manual";
  $("#product-facts").replaceChildren(...[["Estoque", stockText(product)], ["Entrega", modes[mode]]].map(([label, value]) =>
    el("div", {}, el("dt", {}, label), el("dd", {}, value))));
  $("#product-price").replaceChildren(...[
    mode !== "ticket" && cents(product.compare_at_price) > cents(product.price) && el("del", {}, formatMoney(cents(product.compare_at_price))),
    el("strong", {}, priceText(product)),
    mode !== "ticket" && el("span", {}, "À vista no Pix"),
    mode !== "ticket" && campaign?.discount_percent > 0 && el("small", {}, campaign.discount_percent + "% de desconto no checkout")
  ].filter(Boolean));
  $("#product-description").textContent = product.description || "";
  $("#product-about-title").parentElement.hidden = !(product.description || product.delivery_info);
  $("#product-description").hidden = !product.description;
  $("#product-instructions").hidden = !product.delivery_info;
  $("#product-delivery-copy").textContent = product.delivery_info || "";

  $("#purchase-help-copy").textContent = mode === "ticket"
    ? "Escopo, valor e prazo são combinados pelo Discord."
    : "Após pagar no Pix, envie o comprovante e acompanhe a conferência em Meus pedidos.";

  const actions = $("#product-actions");
  if (mode === "ticket") {
    actions.replaceChildren(el("a", { class: "button primary", href: config.ticketUrl, target: "_blank", rel: "noopener noreferrer" }, "Pedir orçamento no Discord"));
  } else if ((configured || simulated) && quantityLimit(product) > 0) {
    actions.replaceChildren(
      el("a", { class: "button primary", href: shopLink({ comprar: product.id }) }, "Comprar agora"),
      action("Adicionar ao carrinho", () => {
        const added = addProduct(product.id);
        toast(added ? "Produto adicionado ao carrinho." : "Você atingiu o limite disponível do carrinho.", !added);
      })
    );
  } else {
    actions.replaceChildren(el("p", { class: "notice" }, quantityLimit(product) > 0 ? "Compras online indisponíveis no momento." : "Opção esgotada."));
  }
}

bindPublicPage("product");
const context = catalogContext();
for (const link of document.querySelectorAll("[data-catalog-link]")) link.href = localPage("./#catalogo", context);
$("#product-account").href = localPage("pedidos.html#conta");
$("#product-cart").href = shopLink({ carrinho: "1" });
window.addEventListener("cartUpdated", updateCart);
updateCart();

async function showProduct() {
  const state = $("#product-state");
  try {
    const [{ categories, products }, content] = await Promise.all([
      configured || simulated ? catalog() : localData(),
      getContent().catch(() => localData())
    ]);
    renderSupplier(content.settings);
    const requested = params.get("produto");
    const options = productFamilies(products).find(family => family.some(item => productSlug(item) === requested));
    if (!options) {
      state.textContent = "Produto não encontrado ou indisponível.";
      return;
    }
    const base = options[0];
    const category = categories.find(item => item.id === base.category_id);
    const requestedOption = params.get("variacao") || (requested !== productSlug(base) ? requested : "");
    const selected = options.find(item => productSlug(item) === requestedOption) || startingProduct(options);
    const campaign = currentEvent(content.events);
    applyTheme(content.settings, campaign);
    applyCatalog(products);
    document.title = base.name + " | Moonlight Store";
    const description = (selected.description || base.description || "Veja preço, opções e entrega na Moonlight Store.").trim();
    $('meta[name="description"]').content = description.replace(/\s+/g, " ").slice(0, 160);
    $("#product-name").textContent = base.name;
    $("#product-crumb").textContent = base.name;
    $("#product-crumb").hidden = false;
    $("#product-category").textContent = category?.name || "";
    $("#product-variations").hidden = options.length < 2;
    if (options.length > 1) $("#product-options").replaceChildren(...options.map(option => {
      const radio = el("input", { type: "radio", name: "variacao", value: productSlug(option), checked: option === selected });
      radio.addEventListener("change", () => {
        if (location.protocol !== "file:") history.replaceState(null, "", productPage(base, option));
        renderSelection(option, base, category, campaign);
      });
      return el("label", { class: "product-option" }, radio,
        el("span", {}, el("strong", {}, option.variant_label || option.name), el("small", {}, stockText(option))),
        el("b", {}, priceText(option)));
    }));
    renderSelection(selected, base, category, campaign);
    state.hidden = true;
    $("#product-content").hidden = false;
  } catch {
    state.textContent = "Não foi possível carregar o produto. Tente atualizar a página.";
  }
}

showProduct();
