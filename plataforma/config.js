// Configuração da página de vendas. Edite aqui, sem mexer no resto.
// Tudo o que aparece como urgência precisa ser verdade: atualize as vagas conforme as vendas.
export const LP = {
  // Os botões de compra abrem o formulário de consultoria. Ao enviar, a pessoa vai para este WhatsApp
  // (DDI+DDD, só números) com as respostas já escritas na mensagem.
  whatsapp: "5551989073946",
  // Cópia de cada formulário por e-mail, via Web3Forms (grátis): crie a chave em web3forms.com com o seu
  // e-mail e cole aqui. Essa chave pode ficar pública: ela só permite enviar formulários para o seu e-mail,
  // e o endereço não aparece no código. Vazio = sem cópia por e-mail (o WhatsApp continua funcionando).
  emailChave: "",

  implantacao: 270,          // R$ da implantação na condição de fundadora
  implantacaoDepois: 397,    // R$ da implantação depois que a condição acabar (confirme este valor)
  mensalidade: 49.9,

  vagasTotal: 20,            // vagas da turma de fundadoras
  vagasRestantes: 20,        // ATUALIZE a cada venda
  prazo: "2026-12-31T23:59:59-03:00", // fim da condição de fundadora (horário de Brasília)

  lojaExemplo: "https://genally.com.br/",
};
