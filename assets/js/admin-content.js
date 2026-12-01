import { action, copyText, el, formatMoney, orderDate, toast } from "./ui.js";
import { publicLink } from "./content.js";

export const extraTitles = {
  ml_store_events: "Eventos", ml_store_cards: "Cards do topo", ml_store_settings: "Aparência",
  ml_store_legal: "Textos legais", ml_affiliates: "Afiliados", ml_vip_members: "Clientes VIP"
};

export const addLabels = { products: "Novo produto", categories: "Nova categoria", coupons: "Novo cupom",
  ml_store_events: "Novo evento", ml_store_cards: "Novo card", ml_affiliates: "Novo afiliado", ml_vip_members: "Novo VIP" };

const color = (id, title, fallback) => [id, title, "color", {}, fallback];
const active = ["active", "Ativo", "checkbox", {}, true];
export const extraFields = {
  ml_store_events: [
    ["name", "Nome do evento", "text", { required: true, maxlength: 100 }],
    ["description", "Texto do evento", "textarea", { required: true, maxlength: 600 }],
    ["starts_at", "Início (horário de Brasília)", "datetime-local", { required: true }],
    ["ends_at", "Término (horário de Brasília)", "datetime-local", { required: true }],
    ["layout", "Tema", "select", {}, [["eclipse", "Eclipse"], ["aurora", "Aurora"], ["base", "Manter visual da loja"]]],
    ["discount_percent", "Desconto automático (%)", "number", { min: 0, max: 99, step: ".01", required: true }, 0],
    ["featured_coupon", "Cupom divulgado (cadastre em Cupons)", "text", { maxlength: 40 }],
    ["allow_stack", "Somar desconto do evento e cupom", "checkbox"],
    color("accent", "Destaque", "#ffbf62"), color("secondary", "Cor secundária", "#8d9fff"), color("background", "Fundo", "#100e24"),
    active
  ],
  ml_store_cards: [
    ["name", "Título", "text", { maxlength: 90, required: true }],
    ["description", "Texto do card", "textarea", { maxlength: 180 }],
    ["icon", "Ícone ou emoji", "text", { maxlength: 12 }, "✦"],
    ["link", "Destino (#categorias, ticket ou URL HTTPS)", "text", { maxlength: 1000 }],
    ["sort_order", "Posição", "number", { min: 0, max: 10000, step: 1, required: true }, 0],
    active
  ],
  ml_store_settings: [
    ["slogan", "Slogan", "text", { required: true, maxlength: 100 }],
    ["intro", "Descrição da loja", "textarea", { required: true, maxlength: 400 }],
    color("accent", "Destaque", "#ffc74f"), color("secondary", "Cor secundária", "#8bc5ff"), color("background", "Fundo", "#080e1b"),
    ["support_hours", "Horários de suporte", "text", { maxlength: 200 }],
    ["supplier_name", "Nome legal do fornecedor", "text", { maxlength: 200 }],
    ["supplier_document", "Documento do fornecedor", "text", { maxlength: 40 }],
    ["supplier_address", "Endereço do fornecedor", "text", { maxlength: 300 }]
  ],
  ml_store_legal: [
    ["title", "Título", "text", { required: true, maxlength: 150 }],
    ["body", "Texto (separe seções com uma linha em branco)", "textarea", { required: true, rows: 15, maxlength: 40000 }]
  ],
  ml_vip_members: [
    ["name", "Nome", "text", { required: true, maxlength: 100 }],
    ["email", "E-mail usado no login da loja", "email", { required: true, maxlength: 254 }],
    active
  ],
  ml_affiliates: [
    ["name", "Nome do parceiro", "text", { required: true, maxlength: 100 }],
    ["contact", "Contato", "text", { maxlength: 200 }],
    ["commission_percent", "Comissão (%)", "number", { required: true, min: 0, max: 100, step: ".01" }, 0],
    active
  ]
};

export function normalizeContent(entity, values) {
  if (entity === "ml_store_events") {
    if (values.ends_at <= values.starts_at) throw new Error("O término precisa ser posterior ao início.");
    values.featured_coupon = values.featured_coupon?.toUpperCase() || null;
    if (values.featured_coupon && !/^[A-Z0-9_-]{1,40}$/.test(values.featured_coupon)) throw new Error("Código do cupom inválido.");
  }
  if (entity === "ml_vip_members") values.email = values.email.toLowerCase();
  if (entity === "ml_store_cards" && values.link && !publicLink(values.link)) throw new Error("Informe um link HTTPS, um destino da página ou ticket.");
  return values;
}

export function contentRows(entity, rows, table, editActions, affiliates = []) {
  const edit = row => action("Editar", () => editActions.edit(row));
  if (entity === "ml_store_settings") return table(["Slogan", "Ações"], rows.map(row => [row.slogan, edit(row)]));
  if (entity === "ml_store_legal") return table(["Documento", "Ações"], rows.map(row => [row.title, edit(row)]));
  if (entity === "ml_store_cards") return table(["Card", "Posição", "Situação", "Ações"], rows.map(row =>
    [row.name, String(row.sort_order), row.active ? "Ativo" : "Oculto", editActions.row(row)]));
  if (entity === "ml_store_events") return table(["Evento", "Início e término", "Oferta", "Situação", "Ações"], rows.map(row =>
    [row.name, orderDate(row.starts_at) + " · " + orderDate(row.ends_at), Number(row.discount_percent) + "%",
      !row.active ? "Desativado" : Date.parse(row.starts_at) > Date.now() ? "Agendado" : Date.parse(row.ends_at) <= Date.now() ? "Encerrado" : "Em andamento",
      editActions.row(row)]));
  if (entity === "ml_vip_members") return table(["Cliente", "E-mail", "Situação", "Ações"], rows.map(row =>
    [row.name, row.email, row.active ? "Ativo" : "Inativo", editActions.row(row)]));
  return table(["Afiliado", "Comissão", "Vendas aprovadas", "Comissões registradas", "Ações"], rows.map(row => {
    const summary = affiliates.find(item => item.affiliate_id === row.id);
    return [row.name, row.commission_percent + "%", String(summary?.orders || 0), formatMoney(summary?.commission_cents || 0), editActions.row(row)];
  }));
}

export function paintMode(form) {
  const mode = form.elements.namedItem("delivery_mode");
  if (!mode) return;
  const delivery = form.elements.namedItem("delivery_file");
  const price = form.elements.namedItem("price");
  const sync = () => {
    delivery.closest("label").hidden = mode.value !== "automatic";
    delivery.disabled = mode.value !== "automatic";
    price.required = mode.value !== "ticket";
  };
  mode.addEventListener("change", sync);
  sync();
}

export function referralLink(code) {
  return action("Copiar link", async () => {
    const url = new URL("./", location.href);
    url.searchParams.set("cupom", code);
    toast(await copyText(url.href) ? "Link do cupom copiado." : url.href);
  }, "link-button");
}


