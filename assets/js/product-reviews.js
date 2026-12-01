import { demoMode, localEditor, simulated } from "./config.js";
import { configured, getClient, storeApi } from "./supabase-client.js";
import { $, $$, bindDialog, busy, el, localPage, setNotice, showDialog, toast } from "./ui.js";
import { reviewExamples } from "./review-examples.js";
import { createReviewReel, stars } from "./review-reel.js";

const storageKey = demoMode ? "moonlight-premium-demo-reviews-v1" : "moonlight-premium-local-reviews-v1";
const projection = "id,author_name,product_name,rating,body,purchase_verified,created_at";

export function setupReviews() {
  const section = $("#avaliacoes");
  const message = $("#reviews-message");
  const emptyState = $("#review-empty");
  const previewLink = $("#review-demo");
  const usesExamples = localEditor || demoMode;
  const triggers = $$("[data-open-review]");
  const dialog = $("#review-dialog");
  const detail = $("#review-detail-dialog");
  const form = $("#review-form");
  const notice = $("#review-notice");
  const productSelect = $("#review-product");
  const submit = $("#review-submit");
  const signIn = $("#review-account-link");
  const live = configured && !simulated;
  let products = [];
  let catalogReady = false;
  let feedRequest = 0;
  let shown = [];
  let feedState = live ? "loading" : "ready";

  bindDialog(dialog);
  bindDialog(detail);
  const display = createReviewReel(section, (review, button) => {
    $("#review-detail-title").textContent = review.author_name;
    $("#review-detail-body").replaceChildren(
      stars(review.rating), el("p", { class: "review-detail-copy" }, review.body),
      el("strong", {}, review.product_name),
      el("p", { class: "muted" }, review.example ? "Modelo da vitrine de demonstração." :
        review.preview ? "Avaliação da prévia local." : review.purchase_verified ? "Compra verificada." : "Compra por ticket declarada pelo cliente."));
    showDialog(detail, button);
  });

  function redraw() {
    display(shown);
    emptyState.hidden = shown.length > 0 || feedState !== "ready";
    if (usesExamples) message.textContent = "Avaliações de demonstração. Confira como elas ficam na vitrine.";
    else if (feedState === "loading") message.textContent = "Carregando avaliações…";
    else if (feedState === "error") message.textContent = "Não foi possível carregar as avaliações agora.";
    else message.textContent = shown.length ? "Opiniões sobre os produtos da Moonlight." : "";
    const canReview = products.length > 0 && (live || simulated);
    for (const trigger of triggers) trigger.hidden = !canReview;
    previewLink.hidden = !localEditor || demoMode || canReview;
  }

  function previewSaved() {
    if (!simulated) return [];
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) || "[]");
      return Array.isArray(data) ? data.filter(item => item?.preview && typeof item.id === "string" && Number.isInteger(item.rating)
        && item.rating >= 1 && item.rating <= 5 && typeof item.body === "string"
        && typeof item.product_name === "string" && typeof item.author_name === "string") : [];
    } catch { return []; }
  }

  async function refresh() {
    if (!live) {
      shown = [...previewSaved(), ...(usesExamples ? reviewExamples : [])];
      redraw();
      return;
    }
    const request = ++feedRequest;
    try {
      const client = await getClient();
      const { data, error } = await client.from("ml_product_reviews").select(projection)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(40);
      if (error) throw error;
      if (request !== feedRequest) return;
      shown = data ?? [];
      feedState = "ready";
      redraw();
    } catch {
      if (request !== feedRequest) return;
      feedState = "error";
      redraw();
    }
  }

  function renderOptions() {
    const current = productSelect.value;
    productSelect.replaceChildren(el("option", { value: "" }, "Escolha um produto"),
      ...products.map(product => el("option", { value: product.id }, product.name)));
    if (products.some(product => product.id === current)) productSelect.value = current;
    productSelect.disabled = !products.length;
    submit.disabled = !products.length || (!live && !simulated);
  }

  function openForm(event) {
    renderOptions();
    signIn.href = localPage("pedidos.html#conta");
    signIn.hidden = true;
    const reason = catalogReady ? "Nenhum produto publicado para avaliar." : "O catálogo ainda está sendo carregado.";
    setNotice(notice, !products.length ? reason :
      simulated ? "A avaliação será salva apenas neste navegador." :
      live ? "" : "O envio fica disponível quando a loja estiver conectada.");
    showDialog(dialog, event.currentTarget);
  }
  for (const trigger of triggers) trigger.addEventListener("click", openForm);

  form.addEventListener("submit", event => {
    event.preventDefault();
    const fields = new FormData(form);
    const product = products.find(item => item.id === fields.get("product"));
    const rating = Number(fields.get("rating"));
    const body = String(fields.get("feedback") ?? "").trim();
    if (!product || !Number.isInteger(rating) || rating < 1 || rating > 5 || body.length < 15 || body.length > 500) {
      setNotice(notice, "Escolha um produto e uma nota e escreva de 15 a 500 caracteres.", true);
      return;
    }
    const close = $("[data-close]", dialog);
    close.disabled = true;
    dialog.setAttribute("data-locked", "");
    setNotice(notice, "");
    signIn.hidden = true;
    busy(submit, "Enviando…", async () => {
      try {
        let pendingModeration = false;
        if (simulated) {
          const row = { id: crypto.randomUUID(), author_name: "Seu feedback", product_name: product.name,
            rating, body, preview: true };
          localStorage.setItem(storageKey, JSON.stringify([row, ...previewSaved()].slice(0, 20)));
          await refresh();
        } else {
          if (!live) throw new Error("O envio está indisponível nesta prévia.");
          const review = await storeApi("review_add", { product_id: product.id, rating, feedback: body });
          pendingModeration = review.moderation_status === "pendente";
          if (!pendingModeration) {
            feedRequest++;
            feedState = "ready";
            shown = [review, ...shown.filter(item => item.id !== review.id)].slice(0, 40);
            redraw();
          }
        }
        form.reset();
        dialog.close();
        toast(simulated ? "Avaliação salva nesta prévia." : pendingModeration
          ? "Avaliação enviada para análise." : "Sua avaliação foi publicada.");
      } catch (error) {
        signIn.hidden = error.status !== 401;
        setNotice(notice, error.message || "Não foi possível enviar a avaliação.", true);
      } finally {
        close.disabled = false;
        dialog.removeAttribute("data-locked");
      }
    });
  });

  previewLink.href = localPage("./#avaliacoes", { demo: "1" });
  refresh();
  return {
    setProducts(catalog) {
      products = catalog;
      catalogReady = true;
      renderOptions();
      redraw();
      if (dialog.open && products.length) setNotice(notice, simulated ? "A avaliação será salva apenas neste navegador." :
        live ? "" : "O envio fica disponível quando a loja estiver conectada.");
    }
  };
}
