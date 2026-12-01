import { demoMode, localEditor } from "./config.js";

const key = demoMode ? "moonlight-premium-demo-cart-v2" : localEditor ? "moonlight-premium-editor-cart-v1" : "moonlight-premium-cart-v2";
const maxLines = 30;
export const maxQuantity = 20;
const validId = value => typeof value === "string" && /^[a-zA-Z0-9-]{1,50}$/.test(value);
let fallback = { rows: [], purchases: [] };
let catalog = null;

function normalize(rows) {
  if (!Array.isArray(rows)) return [];
  const result = new Map();
  for (const row of rows) {
    if (!validId(row?.product_id) || !Number.isInteger(row.quantity) || row.quantity < 1) continue;
    if (result.size >= maxLines && !result.has(row.product_id)) continue;
    result.set(row.product_id, Math.min(maxQuantity, row.quantity + (result.get(row.product_id) || 0)));
  }
  return Array.from(result, ([product_id, quantity]) => ({ product_id, quantity }));
}

function readState() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "null");
    if (Array.isArray(stored)) return { rows: normalize(stored), purchases: [] };
    if (stored && Array.isArray(stored.rows)) {
      return { rows: normalize(stored.rows), purchases: Array.isArray(stored.purchases) ? stored.purchases : [] };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function readCart() {
  return readState().rows;
}

function save(rows, purchases = readState().purchases) {
  fallback = { rows: normalize(rows), purchases };
  try { localStorage.setItem(key, JSON.stringify(fallback)); } catch { /* sessão em memória */ }
  window.dispatchEvent(new Event("cartUpdated"));
}

export function applyCatalog(products) {
  catalog = new Map(products.map(product => [product.id, product]));
  window.dispatchEvent(new Event("cartUpdated"));
}

export function cartRows() {
  return readCart().map(row => ({ ...row, product: catalog?.get(row.product_id) }));
}

export function quantityLimit(product) {
  if (product?.delivery_mode === "ticket") return 0;
  return !product ? maxQuantity : product.stock < 0 || product.stock == null
    ? maxQuantity : Math.min(maxQuantity, product.stock);
}

export function changeQuantity(id, quantity) {
  if (!validId(id)) return false;
  const rows = readCart();
  const item = rows.find(row => row.product_id === id);
  if (quantity <= 0) {
    save(rows.filter(row => row.product_id !== id));
    return true;
  }
  if (quantity > quantityLimit(catalog?.get(id))) return false;
  if (item) item.quantity = quantity;
  else {
    if (rows.length >= maxLines) return false;
    rows.push({ product_id: id, quantity });
  }
  save(rows);
  return true;
}

export function addProduct(id) {
  return changeQuantity(id, (readCart().find(row => row.product_id === id)?.quantity || 0) + 1);
}

export function completePurchase(items, purchaseId) {
  const state = readState();
  if (purchaseId && state.purchases.includes(purchaseId)) return;
  const bought = new Map(items.map(item => [item.product_id, Number(item.quantity)]));
  const rows = state.rows.map(item => ({ ...item, quantity: item.quantity - (bought.get(item.product_id) || 0) }));
  save(rows, purchaseId ? [purchaseId, ...state.purchases].slice(0, 100) : state.purchases);
}

window.addEventListener("storage", event => {
  if (event.key === key || event.key === null) {
    if (event.newValue === null) fallback = { rows: [], purchases: [] };
    window.dispatchEvent(new Event("cartUpdated"));
  }
});

