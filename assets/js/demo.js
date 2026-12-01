import { demoMode, localEditor } from "./config.js";
import { defaults } from "./store-defaults.js";
import { currentEvent, localData } from "./content.js";

const categories = defaults.categories;
const [subscriptions, bots, servers, sites] = [
  "10000000-0000-4000-8000-000000000001", "10000000-0000-4000-8000-000000000002",
  "10000000-0000-4000-8000-000000000003", "10000000-0000-4000-8000-000000000004"
];
const samples = [
  ["moonlight-tickets", "Moonlight Tickets", bots, "Modelo de código para organizar atendimentos no Discord.", 29.90, "manual"],
  ["moonlight-auth", "Moonlight Auth", bots, "Modelo de código para verificação e entrada de membros.", 34.90, "manual"],
  ["assinatura-demo", "Assinatura digital", subscriptions, "Exemplo de produto com acesso por período determinado.", 19.90, "manual"],
  ["estrutura-discord", "Estrutura para Discord", servers, "Exemplo de estrutura com canais e cargos para uma comunidade.", 49.90, "manual"],
  ["site-sob-medida", "Site sob medida", sites, "Exemplo de contratação de um projeto web por orçamento.", 0, "ticket"]
];
const products = samples.map(([id, name, category_id, description, price, delivery_mode]) =>
  ({ id, name, category_id, description, price, delivery_mode, badge: "Demonstração", is_featured: true, stock: -1 }));
export const previewOrderKey = demoMode ? "moonlight-premium-demo-orders-v2" : "moonlight-premium-editor-orders-v1";
const key = previewOrderKey;
const getOrders = () => JSON.parse(sessionStorage.getItem(key) || "{}");
const saveOrders = orders => sessionStorage.setItem(key, JSON.stringify(orders));

const approvedNotice = () => new Promise(resolve => setTimeout(resolve, 200));

function quote({ items, coupon }) {
  const local = localData();
  const lines = items.map(item => {
    const product = (demoMode ? products : local.products).find(p => p.id === item.product_id);
    if (!product || product.delivery_mode === "ticket" || product.active === false) throw new Error("Há produtos indisponíveis no carrinho.");
    const price = Math.round(product.price * 100);
    return { product_id: product.id, product_name: product.name, quantity: item.quantity,
      unit_price: product.price, subtotal: (price * item.quantity) / 100,
      delivery_path: localEditor && product.delivery_mode === "automatic" ? product.delivery_path : null };
  });
  const subtotal = lines.reduce((sum, line) => sum + Math.round(line.subtotal * 100), 0);
  const campaign = currentEvent(local.events);
  const offer = Math.round(subtotal * Number(campaign?.discount_percent || 0) / 100);
  const entry = demoMode && coupon === "MOONLIGHT10" ? { discount_percent: 10 }
    : local.coupons.find(item => item.active && item.code === coupon && (!item.expires_at || Date.parse(item.expires_at) > Date.now())
      && (item.max_uses == null || Number(item.uses || 0) < item.max_uses) && subtotal >= Number(item.min_order_value || 0) * 100);
  if (coupon && !entry) throw new Error(demoMode ? "Cupom indisponível. Na demonstração, use MOONLIGHT10." : "Cupom indisponível.");
  if (entry?.vip_only) throw new Error("Este cupom exige uma conta VIP conectada.");
  const eligible = entry?.product_id ? lines.filter(line => line.product_id === entry.product_id)
    .reduce((sum, line) => sum + Math.round(line.subtotal * 100), 0) : subtotal;
  const extra = !entry || !eligible ? 0 : entry.discount_percent > 0
    ? Math.round(eligible * entry.discount_percent / 100) : Math.min(eligible, Math.round(entry.discount_fixed * 100));
  if (entry && (extra <= 0 || extra >= subtotal)) throw new Error("Cupom indisponível.");
  const discount = Math.min(subtotal - 1, campaign?.allow_stack ? offer + extra : Math.max(offer, extra));
  return { items: lines, subtotal_cents: subtotal, discount_cents: discount, total_cents: subtotal - discount,
    fingerprint: JSON.stringify([lines, coupon, discount]) };
}

export const demoStore = {
  catalog: async () => ({ categories, products }),
  async api(operation, payload) {
    await approvedNotice();
    if (operation === "quote") return quote(payload);
    if (operation === "history") return Object.values(getOrders()).reverse();
    const orders = getOrders();
    const find = () => payload.number
      ? Object.values(orders).find(order => String(order.number) === String(payload.number))
      : orders[payload.request_id];
    if (operation === "create") {
      if (!payload.accepted_terms) throw new Error("Aceite os termos para continuar.");
      const previous = orders[payload.request_id];
      if (previous) return previous;
      const pricing = quote(payload);
      if (pricing.fingerprint !== payload.fingerprint) return { changed: true, quote: pricing };
      const order = { ...pricing, id: payload.request_id, request_id: payload.request_id, number: 1042 + Object.keys(orders).length,
        status: "PENDENTE", can_resume: true, created_at: new Date().toISOString(), code: "DEMO-" + payload.request_id.slice(0, 8).toUpperCase() };
      orders[order.id] = order;
      saveOrders(orders);
      return order;
    }
    const order = find();
    if (operation === "resume" && !order && !payload.number) return null;
    if (!order || (payload.code && payload.code !== order.code)) {
      const failure = new Error("Pedido não encontrado. Confira os dados.");
      failure.status = 404;
      throw failure;
    }
    if (operation === "download") {
      const item = order.items.find(item => item.product_id === payload.product_id);
      if (!item?.delivery_path || !["PAGO", "ENTREGUE"].includes(order.status)) throw new Error("Arquivo ainda indisponível.");
      return { preview_path: item.delivery_path };
    }
    if (operation === "receipt") {
      order.status = "COMPROVANTE_ENVIADO";
      orders[order.id] = order;
      saveOrders(orders);
    }
    if (operation === "code") {
      if (payload.rotate) {
        order.code = "DEMO-" + crypto.randomUUID().slice(0, 8).toUpperCase();
        saveOrders(orders);
      }
      return { code: order.code };
    }
    return order;
  }
};



