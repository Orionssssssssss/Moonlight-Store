// Illustrative copy shown only in the storefront preview.
const examples = [
  ["Marina V.", 5, "Site profissional", "A página ficou com a identidade da minha marca. No celular, o botão de contato ficou fácil de achar e os serviços ficaram bem organizados."],
  ["Rafael B.", 4, "Site intermediário", "Usei para apresentar meu trabalho e receber orçamentos. Pedi um ajuste no formulário e o resultado ficou do jeito que precisava."],
  ["Júlia F.", 5, "Site amador", "Queria uma página simples para divulgar meus projetos. Consegui trocar as fotos e atualizar a descrição sem dificuldade."],
  ["Bruno L.", 5, "Source do bot de ticket", "Organizei os pedidos de suporte por tema. A configuração dos cargos foi direta e o histórico ajudou a equipe a acompanhar os atendimentos."],
  ["Camila T.", 4, "Source do bot de auth", "A verificação deixou a entrada no servidor mais organizada. Demorei um pouco para configurar as permissões, mas o guia ajudou."],
  ["Diego R.", 5, "Site profissional", "O catálogo ficou claro, com espaço para explicar cada serviço. Gostei de poder mandar o endereço direto para quem pede orçamento."],
  ["Natália M.", 5, "Site intermediário", "A apresentação dos planos ficou bem melhor. As cores combinaram com o material que eu já usava nas redes."],
  ["Lucas P.", 4, "Site amador", "Serviu bem para publicar meu portfólio. Fiz pequenos ajustes nos textos e gostei de como a página ficou no celular."],
  ["Beatriz C.", 5, "Source do bot de ticket", "A equipe deixou de perder pedidos nas mensagens gerais. Gostei de ter um fluxo separado para dúvidas, compras e suporte."],
  ["Henrique S.", 4, "Source do bot de auth", "A instalação funcionou e o processo de verificação ficou simples para os membros. O exemplo de configuração fez diferença."]
];

export const reviewExamples = examples.map(([author_name, rating, product_name, body], index) => ({
  id: "example-" + index, author_name, rating, product_name, body, example: true
}));
