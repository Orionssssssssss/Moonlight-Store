import { localPage } from "./ui.js";

export const productSlug = product => product.slug || product.id;
export const catalogSorts = ["featured", "low", "high", "name"];

export function catalogContext(params = new URLSearchParams(location.search)) {
  const context = {};
  const query = params.get("q")?.trim().slice(0, 100);
  const category = params.get("categoria");
  const order = params.get("ordem");
  if (query) context.q = query;
  if (category) context.categoria = category;
  if (catalogSorts.includes(order) && order !== "featured") context.ordem = order;
  return context;
}

export function productFamilies(products) {
  const families = new Map();
  for (const product of products) {
    const key = product.variant_group
      ? JSON.stringify([product.category_id, product.variant_group])
      : product.id;
    if (!families.has(key)) families.set(key, []);
    families.get(key).push(product);
  }
  return [...families.values()];
}

export function startingProduct(options) {
  const purchasable = options.filter(product => product.delivery_mode !== "ticket" && product.stock !== 0);
  return (purchasable.length ? purchasable : options)
    .reduce((lowest, item) => Number(item.price) < Number(lowest.price) ? item : lowest);
}

export function productPage(product, variation, context = catalogContext()) {
  const params = { ...context, produto: productSlug(product) };
  if (variation) params.variacao = productSlug(variation);
  const referral = new URLSearchParams(location.search).get("cupom");
  if (referral) params.cupom = referral;
  return localPage("produto.html", params);
}

// Sites with the earlier database schema can still display and edit individual products.
export async function selectProductRows(client, fields, build) {
  const select = fieldsWithVariants => build(client.from("products").select(fieldsWithVariants));
  const result = await select(fields + ",variant_group,variant_label");
  if (["42703", "PGRST204"].includes(result.error?.code)) {
    return { ...await select(fields), hasVariants: false };
  }
  return { ...result, hasVariants: !result.error };
}
