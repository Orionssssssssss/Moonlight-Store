import { contentTables, localData, storeLocal } from "./content.js";
import { previewOrderKey } from "./demo.js";

const success = data => ({ data, error: null });
const failure = (code, message) => ({ data: null, error: { code, message } });
const localOrders = () => JSON.parse(sessionStorage.getItem(previewOrderKey) || "{}");

function orderProjection(order) {
  return { ...order, order_number: order.number, order_items: order.items, total: order.total_cents / 100,
    notification_state: "SIMULADO", customer_name: "Cliente de demonstração" };
}

class LocalQuery {
  constructor(table) {
    this.table = table;
    this.filters = [];
    this.ordering = [];
  }
  select() { return this; }
  eq(key, value) { this.filters.push(row => String(row[key]) === String(value)); return this; }
  order(key, { ascending = true } = {}) { this.ordering.push([key, ascending]); return this; }
  range(first, last) { this.bounds = [first, last + 1]; return this; }
  insert(values) { this.operation = "insert"; this.values = values; return this; }
  update(values) { this.operation = "update"; this.values = values; return this; }
  delete() { this.operation = "delete"; return this; }
  single() { this.one = true; return this; }
  maybeSingle() { return this.single(); }
  then(resolve, reject) { return Promise.resolve().then(() => this.execute()).then(resolve, reject); }

  execute() {
    const data = localData();
    const key = contentTables[this.table] || this.table;
    const rows = key === "orders" ? Object.values(localOrders()).map(orderProjection)
      : key === "settings" ? [data.settings] : data[key];
    const selected = rows.filter(row => this.filters.every(filter => filter(row)));
    if (this.operation) {
      const unique = ["slug", "code", "email"].find(field => this.values?.[field]);
      const collision = unique && rows.some(row => row[unique] === this.values[unique] && !selected.includes(row));
      if (collision || (unique && this.operation === "insert" && rows.some(row => row[unique] === this.values[unique]))) return failure("23505");
      if (this.operation === "insert") {
        const row = { id: crypto.randomUUID(), uses: 0, created_at: new Date().toISOString(), ...this.values };
        rows.push(row);
        selected.splice(0, selected.length, row);
      }
      if (this.operation === "update") for (const row of selected) Object.assign(row, this.values);
      if (this.operation === "delete") data[key] = rows.filter(row => !selected.includes(row));
      storeLocal(data);
    }
    if (key === "products") for (const row of selected) row.categories = data.categories.find(item => item.id === row.category_id);
    selected.sort((a, b) => {
      for (const [field, ascending] of this.ordering) {
        if (a[field] === b[field]) continue;
        return (a[field] > b[field] ? 1 : -1) * (ascending ? 1 : -1);
      }
      return 0;
    });
    if (this.one) return selected[0] ? success(selected[0]) : failure("PGRST116");
    return success(this.bounds ? selected.slice(...this.bounds) : selected);
  }
}

export async function readPreviewFile(path, file) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open("moonlight-premium-preview-files", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("deliveries");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = database.transaction("deliveries", file ? "readwrite" : "readonly");
      const table = tx.objectStore("deliveries");
      const request = file ? table.put(file, path) : table.get(path);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally { database.close(); }
}

export const localAdmin = {
  from: table => new LocalQuery(table),
  async rpc(name, args) {
    const data = localData();
    const orders = localOrders();
    const rows = Object.values(orders);
    if (name === "ml_admin_stats") {
      return success({ revenue_cents: rows.filter(row => ["PAGO", "ENTREGUE"].includes(row.status)).reduce((total, row) => total + row.total_cents, 0),
        orders: rows.length, pending: rows.filter(row => ["PENDENTE", "COMPROVANTE_ENVIADO"].includes(row.status)).length, products: data.products.length });
    }
    if (name === "ml_affiliate_summary") return success([]);
    if (name === "ml_admin_transition") {
      const row = orders[args.p_id];
      if (!row || row.status !== args.p_old) return failure("P0001", "STATUS_MUDOU");
      row.status = args.p_new === "PAGO" && row.items.every(item => item.delivery_path) ? "ENTREGUE" : args.p_new;
      row.cancel_reason = args.p_reason;
      sessionStorage.setItem(previewOrderKey, JSON.stringify(orders));
      return success(null);
    }
    if (name === "ml_admin_delete") {
      if (args.p_entity === "categories" && data.products.some(row => row.category_id === args.p_id)) return failure("23503");
      if (args.p_entity === "products" && rows.some(order => order.items.some(item => item.product_id === args.p_id))) return failure("23503");
      return this.from(args.p_entity).delete().eq("id", args.p_id);
    }
    return failure("PGRST116");
  }
};

