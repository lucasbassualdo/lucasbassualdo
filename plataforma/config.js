// Configuração da página de vendas. Edite aqui, sem mexer no resto.
// Tudo o que aparece como urgência precisa ser verdade: atualize as vagas conforme as vendas.
export const LP = {
  // Link de pagamento (Mercado Pago, Asaas, Hotmart, Kiwify…). Enquanto vazio, o botão abre o WhatsApp abaixo.
  checkout: "",
  // WhatsApp com DDI+DDD, só números (ex.: "5511999999999"). Usado se não houver checkout.
  whatsapp: "",

  implantacao: 270,          // R$ da implantação na condição de fundadora
  implantacaoDepois: 397,    // R$ da implantação depois que a condição acabar (confirme este valor)
  mensalidade: 49.9,

  vagasTotal: 20,            // vagas da turma de fundadoras
  vagasRestantes: 20,        // ATUALIZE a cada venda
  prazo: "2026-12-31T23:59:59-03:00", // fim da condição de fundadora (horário de Brasília)

  lojaExemplo: "https://genally.com.br/",
};
