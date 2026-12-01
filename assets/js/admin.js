import { localEditor } from "./config.js";
import { catalogImage } from "./content.js";
import { addLabels, contentRows, extraFields, extraTitles, normalizeContent, paintMode, referralLink } from "./admin-content.js";
import { localAdmin, readPreviewFile } from "./editor-local.js";
import { $, $$, action, bindDialog, busy, cents, el, empty, formatMoney, orderDate, orderItems, safeURL, setNotice, showDialog, statusBadge, statusLabels, toast } from "./ui.js";
import { configured, getClient, storeApi } from "./supabase-client.js";
import { selectProductRows } from "./product-data.js";

const login = $("#admin-login");
const dashboard = $("#admin-dashboard");
const loginForm = $("#login-form");
const loginError = $("#login-error");
const adminPanel = $("#admin-panel");
const editor = $("#admin-editor");
const editorForm = $("#editor-form");
const editorFields = $("#editor-fields");
const editorError = $("#editor-error");
const pageSize = 30;
const titles = { products: "Produtos", categories: "Categorias", orders: "Pedidos", coupons: "Cupons", ...extraTitles };
let client;
let activeTab = "products";
let editing;
let queryVersion = 0;
let page = 0;
let productVariants = localEditor;
const orderFilter = { search: new URLSearchParams(location.search).get("pedido") || "", status: "" };

const fields = {
  ...extraFields,
  products: [
    ["name", "Nome", "text", { required: true, maxlength: 160 }],
    ["slug", "Slug", "text", { maxlength: 160, placeholder: "Gerado a partir do nome" }],
    ["price", "Preço (R$)", "number", { required: true, min: "0", max: "99999999.99", step: ".01" }],
    ["compare_at_price", "Preço anterior (R$)", "number", { min: ".01", max: "99999999.99", step: ".01" }],
    ["category_id", "Categoria", "category"],
    ["badge", "Selo", "text", { maxlength: 45 }],
    ["variant_group", "Grupo de variações (opcional)", "text", { maxlength: 80, placeholder: "Mesmo grupo e categoria em cada opção" }],
    ["variant_label", "Nome da opção (opcional)", "text", { maxlength: 80, placeholder: "Ex. Mensal ou Trimestral" }],
    ["description", "Descrição", "textarea", { maxlength: 2000 }],
    ["stock", "Estoque (-1 = ilimitado)", "number", { required: true, min: -1, max: 1000000, step: 1 }, -1],
    ["image_url", "URL da imagem", "text", { inputmode: "url", maxlength: 1000 }],
    ["file", "Ou enviar JPG, PNG ou WebP", "file", { accept: "image/jpeg,image/png,image/webp" }],
    ["delivery_mode", "Tipo de entrega", "select", {}, [["manual", "Manual"], ["automatic", "Automática após aprovação"], ["ticket", "Compra por ticket"]]],
    ["delivery_info", "Prazo, condições e instruções públicas", "textarea", { maxlength: 1800 }],
    ["delivery_file", "Arquivo da entrega automática (até 30 MB)", "file"],
    ["is_featured", "Destacar na vitrine", "checkbox"],
    ["active", "Produto ativo", "checkbox", {}, true]
  ],
  categories: [
    ["name", "Nome", "text", { required: true, maxlength: 100 }],
    ["slug", "Slug", "text", { maxlength: 120, placeholder: "Gerado a partir do nome" }],
    ["icon", "Ícone (emoji ou símbolo)", "text", { maxlength: 12 }],
    ["sort_order", "Posição", "number", { step: 1, min: 0, max: 100000 }, 0],
    ["description", "Descrição", "textarea", { maxlength: 120 }],
    ["active", "Categoria ativa", "checkbox", {}, true]
  ],
  coupons: [
    ["code", "Código", "text", { required: true, maxlength: 40, pattern: "[A-Za-z0-9_\\-]{1,40}" }],
    ["discount_percent", "Desconto (%)", "number", { min: 0, max: 99.99, step: ".01" }, 0],
    ["discount_fixed", "Desconto fixo (R$)", "number", { min: 0, max: "99999999.99", step: ".01" }, 0],
    ["min_order_value", "Valor mínimo (R$)", "number", { min: 0, max: "99999999.99", step: ".01" }, 0],
    ["expires_at", "Válido até", "datetime-local"],
    ["affiliate_id", "Afiliado vinculado ao cupom", "affiliate"],
    ["product_id", "Produto elegível (opcional)", "product"],
    ["vip_only", "Disponível apenas para VIPs com login", "checkbox"],
    ["max_uses", "Limite de usos", "number", { min: 1, step: 1, max: 1000000 }],
    ["active", "Cupom ativo", "checkbox", {}, true]
  ]
};

async function unwrap(request) {
  const { data, error } = await request;
  if (error) {
    const messages = {
      "23505": "Já existe um registro com estes dados.",
      "23503": "O registro ainda está associado a outros dados.",
      "23514": "Revise os valores informados.",
      "42501": "Sua sessão não tem permissão para esta operação.",
      "PGRST116": "Registro indisponível. Atualize os dados."
    };
    const notices = { STATUS_MUDOU: "O pedido mudou. Atualize a lista antes de tentar novamente.", MOTIVO_INVALIDO: "O motivo deve ter até 500 caracteres." };
    throw new Error(messages[error.code] || notices[error.message] || "Não foi possível concluir a operação.");
  }
  return data;
}

async function enter(user) {
  const allowed = user && !user.is_anonymous && user.app_metadata?.store_role === "admin";
  login.hidden = Boolean(allowed);
  dashboard.hidden = !allowed;
  $("#logout").hidden = !allowed;
  if (!allowed) return;
  if (orderFilter.search) selectTab("orders");
  else loadPanel();
  await loadStats();
}

async function loadStats() {
  const target = $("#stats");
  target.replaceChildren(...Array.from({ length: 4 }, () => el("div", { class: "skeleton", "aria-hidden": "true" })));
  try {
    const stats = await unwrap(client.rpc("ml_admin_stats"));
    const data = [
      ["Total vendido", Number(stats.revenue_cents), formatMoney],
      ["Total de pedidos", Number(stats.orders), String],
      ["Pedidos pendentes", Number(stats.pending), String],
      ["Produtos", Number(stats.products), String]
    ];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.replaceChildren(...data.map(([label, value, format]) => {
      const number = el("strong", {}, format(value));
      if (!reduce && value > 0) {
        const start = performance.now();
        const draw = now => {
          if (!number.isConnected) return;
          const progress = Math.min(1, (now - start) / 400);
          number.textContent = format(Math.round(value * (1 - (1 - progress) ** 3)));
          if (progress < 1) requestAnimationFrame(draw);
        };
        requestAnimationFrame(draw);
      }
      return el("div", { class: "stat" }, el("span", { class: "muted" }, label), number);
    }));
  } catch (error) {
    target.replaceChildren(el("p", { class: "notice error" }, error.message));
  }
}

function selectTab(next) {
  activeTab = next;
  page = 0;
  for (const tab of $$("[data-tab]")) {
    const selected = tab.dataset.tab === activeTab;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  adminPanel.setAttribute("aria-labelledby", "tab-" + next);
  loadPanel();
}

function table(headers, rows) {
  return el("div", { class: "admin-table", tabindex: 0, role: "region", "aria-label": titles[activeTab] },
    el("table", {},
      el("thead", {}, el("tr", {}, ...headers.map(title => el("th", { scope: "col" }, title)))),
      el("tbody", {}, ...rows.map(row => el("tr", {}, ...row.map(cell => el("td", {}, cell)))))));
}

function rowActions(entity, row) {
  return el("div", { class: "actions" },
    action("Editar", () => openEditor(entity, row)),
    action(row.active ? (entity === "products" ? "Arquivar" : "Desativar") : "Ativar", async event => {
      await busy(event.currentTarget, "Salvando…", async () => {
        try {
          await unwrap(client.from(entity).update({ active: !row.active }).eq("id", row.id).select("id").single());
          toast(row.active ? "Registro desativado." : "Registro ativado.");
          loadPanel();
        } catch (error) { toast(error.message, true); }
      });
    }),
    !row.active && action("Excluir", async event => {
      const label = row.name || row.code;
      if (!confirm("Excluir " + label + " definitivamente?")) return;
      await busy(event.currentTarget, "Excluindo…", async () => {
        try {
          if (extraTitles[entity]) await unwrap(client.from(entity).delete().eq("id", row.id).eq("active", false));
          else await unwrap(client.rpc("ml_admin_delete", { p_entity: entity, p_id: row.id }));
          toast("Registro excluído.");
          loadPanel();
          loadStats();
        } catch (error) { toast(error.message, true); }
      });
    })
  );
}

function entityTable(entity, rows) {
  if (entity === "products") return table(["Produto", "Categoria", "Preço", "Disponibilidade", "Ações"], rows.map(row => {
    const thumb = catalogImage(row.image_url);
    return [el("div", { class: "admin-item" }, thumb && el("img", { src: thumb, alt: "", width: 44, height: 44, loading: "lazy", referrerpolicy: "no-referrer" }),
      el("div", {}, el("b", {}, row.name), el("small", {}, row.slug))),
    row.categories?.name || "—", row.delivery_mode === "ticket" && !Number(row.price) ? "Sob orçamento" : formatMoney(cents(row.price)),
    (row.active ? "Ativo" : "Arquivado") + (row.is_featured ? " · Destaque" : "") + ({ ticket: " · Ticket", automatic: " · Automática" }[row.delivery_mode] || " · Manual"), rowActions(entity, row)];
  }));
  if (entity === "categories") return table(["Categoria", "Descrição", "Posição", "Situação", "Ações"], rows.map(row => [
    el("div", {}, el("b", {}, [row.icon, row.name].filter(Boolean).join(" ")), el("small", {}, row.slug)),
    row.description || "—", row.sort_order, row.active ? "Ativa" : "Inativa", rowActions(entity, row)
  ]));
  return table(["Cupom", "Desconto", "Usos", "Validade", "Situação", "Ações"], rows.map(row => [
    el("div", {}, row.code, row.vip_only && el("small", {}, "VIP"), row.affiliate_id && referralLink(row.code)), Number(row.discount_percent) > 0 ? Number(row.discount_percent) + "%" : formatMoney(cents(row.discount_fixed)),
    String(row.uses) + (row.max_uses ? " / " + row.max_uses : ""),
    row.expires_at ? orderDate(row.expires_at) : "Sem prazo", row.active ? "Ativo" : "Inativo", rowActions(entity, row)
  ]));
}

const receiptViewer = $("#receipt-viewer");
const receiptImage = $("#receipt-image");
const receiptCaption = $("#receipt-caption");
const receiptError = $("#receipt-error");
const receiptOpen = receiptViewer && $("[data-receipt-open]", receiptViewer);
let receiptURL = "";

function releaseReceipt() {
  receiptImage.removeAttribute("src");
  receiptURL = "";
  receiptOpen?.setAttribute("disabled", "");
  receiptCaption.textContent = "";
  setNotice(receiptError, "");
}

function viewReceipt(url, row) {
  receiptURL = url;
  receiptCaption.textContent = "Pedido #" + row.order_number;
  receiptOpen?.toggleAttribute("disabled", !url);
  setNotice(receiptError, "");
  receiptImage.hidden = false;
  receiptImage.onerror = () => {
    receiptImage.hidden = true;
    setNotice(receiptError, "Não foi possível exibir o comprovante. O link expira em 1 minuto; gere outro.");
  };
  receiptImage.onload = () => { receiptImage.hidden = false; };
  receiptImage.src = url;
  showDialog(receiptViewer);
}

function orderControls(row) {
  const buttons = [];
  if (row.receipt_path) buttons.push(action("Ver comprovante", async event => {
    const target = event.currentTarget;
    await busy(target, "Carregando…", async () => {
      try {
        const receipt = await storeApi("admin_receipt", { number: String(row.order_number) }, "admin");
        const url = safeURL(receipt.receipt_link);
        if (!url) throw new Error("Comprovante indisponível.");
        viewReceipt(url, row);
      } catch (error) { toast(error.message, true); }
    });
  }));
  const transition = (label, status, confirmation) => action(label, async event => {
    let reason = null;
    if (status === "CANCELADO") {
      reason = prompt("Motivo do cancelamento (visível ao cliente):");
      if (!reason?.trim()) return;
    } else if (!confirm(confirmation)) return;
    await busy(event.currentTarget, "Salvando…", async () => {
      try {
        await unwrap(client.rpc("ml_admin_transition", { p_id: row.id, p_old: row.status, p_new: status, p_reason: reason }));
        toast("Status atualizado.");
        loadPanel();
        loadStats();
      } catch (error) { toast(error.message, true); }
    });
  });
  if (row.status === "COMPROVANTE_ENVIADO") buttons.push(transition("Aprovar pagamento", "PAGO", "Você já confirmou o crédito deste Pix na conta?"));
  if (row.status === "PAGO") buttons.push(transition("Registrar entrega", "ENTREGUE", "Você já enviou o produto ao cliente?"));
  if (["PENDENTE", "COMPROVANTE_ENVIADO"].includes(row.status)) buttons.push(transition("Cancelar pedido", "CANCELADO"));
  if (row.receipt_path && ["PENDENTE", "FALHOU", "INCERTO", "ENVIANDO"].includes(row.notification_state)) {
    buttons.push(action("Enviar aviso ao Discord", async event => {
      if (["INCERTO", "ENVIANDO"].includes(row.notification_state) && !confirm("Confira se o aviso já apareceu no canal antes de reenviar. Continuar?")) return;
      await busy(event.currentTarget, "Enviando…", async () => {
        try {
          const response = await storeApi("admin_notify", { number: String(row.order_number) }, "admin");
          toast(response.state === "ENVIADO" ? "Aviso enviado ao Discord." : "Status do aviso: " + response.state, response.state !== "ENVIADO");
          loadPanel();
        } catch (error) { toast(error.message, true); }
      });
    }));
  }
  return buttons;
}

function renderOrders(rows) {
  return el("div", { class: "admin-orders" }, ...rows.map(row => {
    const controls = orderControls(row);
    return el("article", { class: "order-card stack" },
      el("div", { class: "order-head" }, el("h2", {}, "Pedido #" + row.order_number), statusBadge(row.status)),
      el("div", {}, el("strong", {}, row.customer_name),
        el("p", { class: "muted" }, [row.customer_email, row.customer_discord, orderDate(row.created_at)].filter(Boolean).join(" · "))),
      orderItems(row.order_items),
      el("div", { class: "total-row" }, el("span", {}, "Total"), el("strong", {}, formatMoney(cents(row.total)))),
      row.cancel_reason && el("p", { class: "muted" }, "Cancelamento: " + row.cancel_reason),
      row.receipt_path && el("p", { class: "muted" }, "Aviso no Discord: " + String(row.notification_state || "—").toLowerCase()),
      controls.length > 0 && el("div", { class: "actions" }, ...controls));
  }));
}

function toolbar(entity) {
  if (entity !== "orders") {
    const add = addLabels[entity];
    return el("div", { class: "admin-toolbar" }, el("h2", {}, titles[entity]),
      add && action(add, () => openEditor(entity, {}), "button primary"));
  }
  const search = el("input", { type: "search", name: "search", placeholder: "Número ou e-mail", "aria-label": "Filtrar por número ou e-mail", value: orderFilter.search });
  const status = el("select", { name: "status", "aria-label": "Filtrar por status" },
    el("option", { value: "" }, "Todos os status"),
    ...Object.entries(statusLabels).map(([value, label]) => el("option", { value, selected: orderFilter.status === value }, label)));
  const form = el("form", { class: "admin-toolbar order-toolbar" }, search, status,
    el("button", { type: "submit", class: "button secondary" }, "Filtrar"));
  form.addEventListener("submit", event => {
    event.preventDefault();
    orderFilter.search = search.value.trim();
    orderFilter.status = status.value;
    page = 0;
    loadPanel();
  });
  return form;
}

async function loadPanel() {
  if (!client || dashboard.hidden) return;
  const version = ++queryVersion;
  const entity = activeTab;
  adminPanel.setAttribute("aria-busy", "true");
  adminPanel.replaceChildren(toolbar(entity), el("div", { class: "skeleton", "aria-label": "Carregando" }));
  try {
    const projections = {
      products: "id,name,slug,description,price,compare_at_price,category_id,image_url,badge,stock,is_featured,active,delivery_mode,delivery_info,categories(name)",
      orders: "id,order_number,customer_name,customer_email,customer_discord,total,status,receipt_path,notification_state,cancel_reason,created_at,order_items(product_name,quantity,subtotal)"
    };
    let request = client.from(entity).select(projections[entity] || "*");
    if (entity === "orders") {
      if (orderFilter.search) request = /^[0-9]{1,18}$/.test(orderFilter.search)
        ? request.eq("order_number", orderFilter.search) : request.eq("customer_email", orderFilter.search.toLowerCase());
      if (orderFilter.status) request = request.eq("status", orderFilter.status);
    }
    if (entity === "categories" || entity === "ml_store_cards") request = request.order("sort_order").order("name");
    else if (entity === "ml_store_settings" || entity === "ml_store_legal") request = request.order("id");
    else request = request.order("created_at", { ascending: false });
    const rows = entity === "products"
      ? await unwrap(selectProductRows(client, projections.products, query => query.order("created_at", { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize)).then(result => {
        if (version === queryVersion) productVariants = result.hasVariants;
        return result;
      }))
      : await unwrap(request.range(page * pageSize, (page + 1) * pageSize));
    if (version !== queryVersion) return;
    if (!rows.length && page > 0) {
      page--;
      loadPanel();
      return;
    }
    const affiliateStats = entity === "ml_affiliates" ? await unwrap(client.rpc("ml_affiliate_summary")) : [];
    if (version !== queryVersion) return;
    const visible = rows.slice(0, pageSize);
    const content = !rows.length ? empty("Nenhum registro encontrado")
      : extraTitles[entity] ? contentRows(entity, visible, table, { edit: row => openEditor(entity, row), row: row => rowActions(entity, row) }, affiliateStats)
      : entity === "orders" ? renderOrders(rows.slice(0, pageSize)) : entityTable(entity, rows.slice(0, pageSize));
    adminPanel.replaceChildren(toolbar(entity), content);
    if (page > 0 || rows.length > pageSize) {
      adminPanel.append(el("div", { class: "actions pagination" },
        page > 0 && action("Página anterior", () => { page--; loadPanel(); }),
        el("span", { class: "muted" }, "Página " + (page + 1)),
        rows.length > pageSize && action("Próxima página", () => { page++; loadPanel(); })));
    }
  } catch (error) {
    if (version === queryVersion) adminPanel.replaceChildren(toolbar(entity),
      empty("Falha ao carregar", error.message, action("Tentar novamente", loadPanel)));
  } finally {
    if (version === queryVersion) adminPanel.setAttribute("aria-busy", "false");
  }
}

const slugify = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function openEditor(entity, row) {
  const opener = document.activeElement;
  const inputs = entity === "products" && !productVariants
    ? fields.products.filter(([name]) => !name.startsWith("variant_")) : fields[entity];
  editing = { entity, row, inputs };
  $("#editor-title").textContent = row.id ? "Editar registro" : toolbarLabel(entity);
  setNotice(editorError, "");
  const submit = $("button[type=submit]", editor);
  submit.disabled = true;
  editorFields.replaceChildren(el("div", { class: "skeleton" }));
  showDialog(editor, opener);
  try {
    const list = entity === "products" ? "categories" : entity === "coupons" ? "ml_affiliates" : "";
    const options = list ? await unwrap(client.from(list).select("id,name").order("name")) : [];
    const productOptions = entity === "coupons" ? await unwrap(client.from("products").select("id,name").order("name")) : [];
    const hasFile = entity === "products" && row.id && row.delivery_mode === "automatic"
      ? localEditor ? Boolean(row.delivery_path) : await unwrap(client.rpc("ml_admin_has_file", { p_id: row.id })) : false;
    if (!editor.open || editing?.row !== row) return;
    editing.hasFile = hasFile;
    editorFields.replaceChildren(...inputs.map(([name, title, type, attributes = {}, fallback = ""]) => {
      let value = row[name] ?? fallback;
      if (type === "datetime-local" && value) {
        const date = new Date(value);
        value = entity === "ml_store_events" ? new Date(date.getTime() - 180 * 60000).toISOString().slice(0, 16)
          : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      }
      let node;
      if (type === "textarea") node = el("textarea", { name, rows: 3, ...attributes }, value);
      else if (type === "select") node = el("select", { name }, ...fallback.map(([id, label]) => el("option", { value: id, selected: id === value }, label)));
      else if (["category", "affiliate", "product"].includes(type)) node = el("select", { name }, el("option", { value: "" }, ({ category: "Sem categoria", affiliate: "Sem afiliado", product: "Todos os produtos" })[type]),
        ...(type === "product" ? productOptions : options).map(item => el("option", { value: item.id, selected: item.id === value }, item.name)));
      else if (type === "checkbox") node = el("input", { name, type, checked: Boolean(value) });
      else node = el("input", { name, type, ...(type !== "file" ? { value } : {}), ...attributes });
      return type === "checkbox" ? el("label", { class: "check-field" }, node, title) : el("label", { class: name === "body" ? "admin-wide" : null }, title + (name === "delivery_file" && hasFile ? " · arquivo cadastrado" : ""), node);
    }));
    paintMode(editorForm);
    submit.disabled = false;
    $("input, select", editorFields)?.focus();
  } catch (error) {
    setNotice(editorError, error.message, true);
  }
}

const toolbarLabel = entity => addLabels[entity];

async function uploadImage(file) {
  const formats = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  if (!Object.hasOwn(formats, file.type) || file.size > 5 * 1024 * 1024) throw new Error("Selecione uma imagem JPG, PNG ou WebP de até 5 MB.");
  if (localEditor) {
    if (file.size > 2 * 1024 * 1024) throw new Error("Na prévia local, a imagem deve ter até 2 MB.");
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Não foi possível abrir a imagem."));
      reader.readAsDataURL(file);
    });
  }
  const path = "catalogo/" + crypto.randomUUID() + "." + formats[file.type];
  const bucket = client.storage.from("produtos");
  await unwrap(bucket.upload(path, file, { contentType: file.type, upsert: false, cacheControl: "604800" }));
  return bucket.getPublicUrl(path).data.publicUrl;
}

async function uploadDelivery(file) {
  if (!file.size || file.size > 30 * 1024 * 1024) throw new Error("O arquivo da entrega deve ter até 30 MB.");
  const name = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
  const path = "entregas/" + crypto.randomUUID() + "/" + (!name || name === "." || name === ".." ? "produto" : name);
  if (localEditor) await readPreviewFile(path, file);
  else await unwrap(client.storage.from("entregas").upload(path, file, { contentType: "application/octet-stream", upsert: false }));
  return path;
}

editorForm.addEventListener("submit", event => {
  event.preventDefault();
  busy($("button[type=submit]", editor), "Salvando…", async () => {
    const { entity, row, hasFile, inputs } = editing;
    const values = {};
    const closer = $("[data-close]", editor);
    closer.disabled = true;
    editor.setAttribute("data-locked", "");
    try {
      for (const [name, , type] of inputs) {
        const field = editorForm.elements.namedItem(name);
        if (type === "file") continue;
        if (type === "checkbox") values[name] = field.checked;
        else if (type === "number") values[name] = field.value ? Number(field.value) : null;
        else if (type === "datetime-local") values[name] = field.value
          ? new Date(field.value + (entity === "ml_store_events" ? "-03:00" : "")).toISOString() : null;
        else values[name] = field.value.trim() || null;
      }
      normalizeContent(entity, values);
      if (values.name && ["products", "categories"].includes(entity)) {
        values.slug = slugify(values.slug || values.name);
        if (!values.slug) throw new Error("Informe um slug com letras ou números.");
      }
      if (entity === "products") {
        if (values.variant_group) {
          values.variant_group = slugify(values.variant_group).slice(0, 80);
          if (!values.variant_group || !values.variant_label) throw new Error("Informe o grupo e o nome da variação.");
        } else if (values.variant_label) {
          throw new Error("Informe o grupo para esta variação.");
        }
        const file = editorForm.elements.namedItem("file").files[0];
        const delivery = editorForm.elements.namedItem("delivery_file").files[0];
        values.price ??= 0;
        if (values.delivery_mode !== "ticket" && values.price < .01) throw new Error("Informe um preço maior que zero.");
        if (values.delivery_mode === "automatic" && !delivery && !hasFile) throw new Error("Anexe o arquivo para a entrega automática.");
        if (values.delivery_mode !== "automatic") values.delivery_path = null;
        else if (delivery) values.delivery_path = await uploadDelivery(delivery);
        if (values.compare_at_price != null && values.compare_at_price <= values.price) throw new Error("O preço anterior deve ser maior que o atual.");
        if (values.image_url && !catalogImage(values.image_url)) throw new Error("Use uma URL de imagem HTTPS.");
        if (file) {
          values.image_url = await uploadImage(file);
        }
      }
      if (entity === "coupons") {
        values.code = values.code.toUpperCase();
        values.discount_percent ||= 0;
        values.discount_fixed ||= 0;
        values.min_order_value ||= 0;
        if ((values.discount_percent > 0) === (values.discount_fixed > 0)) throw new Error("Preencha um tipo de desconto: percentual ou fixo.");
        if (values.vip_only && (!values.discount_percent || values.discount_percent > 50)) throw new Error("Cupons VIP devem ter desconto percentual de até 50%.");
        if (values.max_uses && values.max_uses < (row.uses || 0)) throw new Error("O limite deve cobrir os usos já registrados.");
      }
      const request = row.id ? client.from(entity).update(values).eq("id", row.id) : client.from(entity).insert(values);
      await unwrap(request.select("id").single());
      editor.close();
      toast("Registro salvo.");
      loadPanel();
      loadStats();
    } catch (error) {
      // Um timeout pode ocorrer após o banco gravar a URL. A limpeza é revisada separadamente.
      setNotice(editorError, error.message, true);
    } finally {
      editor.removeAttribute("data-locked");
      closer.disabled = false;
    }
  });
});

bindDialog(editor);
if (receiptViewer) {
  bindDialog(receiptViewer);
  receiptViewer.addEventListener("close", releaseReceipt);
  receiptOpen?.addEventListener("click", () => { if (receiptURL) window.open(receiptURL, "_blank", "noopener"); });
}
for (const tab of $$("[data-tab]")) tab.addEventListener("click", () => selectTab(tab.dataset.tab));
const adminTabs = $("#admin-tabs");
const verticalTabs = matchMedia("(min-width: 751px)");
const orientTabs = () => adminTabs.setAttribute("aria-orientation", verticalTabs.matches ? "vertical" : "horizontal");
verticalTabs.addEventListener("change", orientTabs);
orientTabs();
adminTabs.addEventListener("keydown", event => {
  const tabs = $$("[data-tab]");
  const index = tabs.indexOf(event.target);
  if (index < 0) return;
  const next = (index + 1) % tabs.length;
  const previous = (index - 1 + tabs.length) % tabs.length;
  const positions = { ArrowRight: next, ArrowDown: next, ArrowLeft: previous, ArrowUp: previous, Home: 0, End: tabs.length - 1 };
  if (!Object.hasOwn(positions, event.key)) return;
  event.preventDefault();
  tabs[positions[event.key]].focus();
  selectTab(tabs[positions[event.key]].dataset.tab);
});
$("#refresh-data").addEventListener("click", () => { loadPanel(); loadStats(); });
$("#logout").addEventListener("click", event => busy(event.currentTarget, "Saindo…", async () => {
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) toast("Não foi possível encerrar a sessão.", true);
  else {
    await enter(null);
    loginForm.reset();
    $("input", loginForm).focus();
  }
}));

loginForm.addEventListener("submit", event => {
  event.preventDefault();
  busy($("button[type=submit]", login), "Entrando…", async () => {
    setNotice(loginError, "");
    try {
      client = await getClient("admin");
      const input = new FormData(loginForm);
      const { data, error } = await client.auth.signInWithPassword({ email: String(input.get("email")).trim(), password: String(input.get("password")) });
      if (error) throw new Error("Confira seu e-mail e sua senha.");
      if (data.user?.app_metadata?.store_role !== "admin" || data.user?.is_anonymous) {
        await client.auth.signOut({ scope: "local" });
        throw new Error("Esta conta não tem acesso ao painel.");
      }
      loginForm.reset();
      await enter(data.user);
    } catch (error) { setNotice(loginError, error.message, true); }
  });
});

async function restore() {
  if (localEditor) {
    client = localAdmin;
    await enter({ app_metadata: { store_role: "admin" } });
    $("#logout").hidden = true;
    $("#admin-preview").hidden = false;
    return;
  }
  if (!configured) {
    setNotice(loginError, "Configure a conexão com o Supabase para acessar o painel.");
    $("button[type=submit]", login).disabled = true;
    return;
  }
  try {
    client = await getClient("admin");
    const { data, error } = await client.auth.getSession();
    if (!error && data.session) {
      const verified = await client.auth.getUser();
      if (!verified.error) await enter(verified.data.user);
    }
    client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (event === "TOKEN_REFRESHED" && session?.user?.app_metadata?.store_role !== "admin")) enter(null);
    });
  } catch (error) {
    setNotice(loginError, error.message, true);
  }
}
restore();


