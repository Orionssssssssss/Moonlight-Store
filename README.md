# Moonlight Store Premium

A vitrine usa HTML, CSS e JavaScript. Mantém as integrações e os fluxos da loja anterior e usa o mesmo esquema e a mesma função do Supabase em produção. O estado da prévia local é independente da versão anterior.

## Prévia local

Na raiz do projeto, execute:

    npx serve site-novo-premium --listen tcp://127.0.0.1:3083

- `/`: vitrine e editor local. O catálogo começa vazio conforme o formulário.
- `/admin.html`: gerencie produtos, categorias, pedidos, cupons, eventos, atalhos, identidade, políticas, afiliados e VIPs. As alterações locais ficam no navegador.
- `/?demo=1`: catálogo de exemplos separado, com itens e avaliações identificados como demonstração. O cupom de exemplo é `MOONLIGHT10`. Checkout e comprovantes são simulados.
- `/pedidos.html`: conta do cliente e consulta de pedidos. A demonstração permite consultar pedidos simulados no mesmo navegador. O login real depende do Supabase.
- A lupa do menu abre a busca rápida. O atalho é `Ctrl+K` ou `Cmd+K`. Use as setas e Enter para escolher uma sugestão.
- O botão **Reduzir animações**, no rodapé, pausa o movimento decorativo e guarda a preferência nesse navegador.

Também é possível abrir `index.html` como arquivo para ver a vitrine. Use o servidor HTTP para o painel local e o fluxo simulado. Se alterar os módulos JS, gere novamente os scripts usados em `file://`:

    cd site-novo-premium
    npx --yes esbuild@0.28.2 assets/js/cinematic.js assets/js/main.js assets/js/admin.js assets/js/events-page.js assets/js/legal.js assets/js/pedidos.js assets/js/product-page.js --bundle --platform=browser --format=iife --minify --outdir=assets/js/file-preview

## Acesso administrativo

Em localhost, com `liveEnabled: false`, o painel abre direto no modo de prévia.
Para o painel de produção, crie ou escolha sua conta pessoal em **Authentication → Users** no Supabase, configure a senha dessa conta e atribua a função `store_role: admin` aos metadados de aplicativo. O [passo 3 do guia de integração](../site/README.md) contém o SQL para atribuir o papel pelo UUID do usuário. Depois, entre com seu e-mail e sua senha no painel publicado.

## Publicação

O catálogo real é cadastrado pelo painel. Faça a implantação de `../supabase_schema.sql` e da função `../supabase/functions/moonlight-store`. O [guia de integração da loja anterior](../site/README.md) documenta configuração de autenticação, buckets, função, segredos e integração com o Discord. Sirva somente esta pasta no domínio final e configure as URLs de retorno com o domínio que for publicado.

Em `assets/js/config.js`, preencha os dados Pix e a chave pública do Turnstile de acordo com a operação, incluindo a cidade do recebedor. A chave publicável do Supabase já está configurada. Os segredos e o webhook devem ficar no serviço privado. Revise o fornecedor, os textos legais e o catálogo real antes de ativar `liveEnabled`. As campanhas são opcionais e aparecem na vitrine somente quando ativas. O painel controla os temas, cupons, produtos e instruções de entrega.

### Checklist de lançamento

- [ ] Configure o domínio HTTPS e mantenha somente `site-novo-premium/` como raiz publicada. Ajuste as origens da função e as URLs de retorno da autenticação para esse domínio. No HTML da vitrine, use a URL HTTPS absoluta da imagem de compartilhamento em `og:image`.
- [ ] Aplique o esquema e publique a função. Confirme a conta de administrador, os buckets privados de comprovantes e entregas e os avisos no canal correto do Discord.
- [ ] Cadastre os produtos reais com preço, estoque, imagem e condições de entrega. Complete os dados do fornecedor e revise os termos, a privacidade e o reembolso.
- [ ] Configure os dados do recebedor Pix e o Turnstile. Confira o fluxo de acesso por e-mail e os provedores de login que ficarão disponíveis.
- [ ] No ambiente de homologação, valide o checkout, a confirmação do comprovante, a atualização de status e o acesso aos arquivos de entrega. Ative `liveEnabled` no ambiente de produção depois dessa conferência.

A revisão local percorreu as seis páginas, busca por teclado, retorno ao catálogo filtrado, cadastro de teste no painel, avaliação local e compra simulada com cupom, comprovante e acompanhamento. Produção, login real, recebimento Pix e entrega de arquivos reais dependem das configurações acima.
