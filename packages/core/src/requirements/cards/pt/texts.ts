import { type OfficialText } from "../../requirement-contract";

const READ_ON = "2026-12-26";

const PLACE = { country: "PT" };

export const PORTUGAL_LABOR_CODE: OfficialText = {
  articles: {
    "artigo 100.º": "Microempresa a que emprega menos de 10 trabalhadores",
    "artigo 131.º, n.º 1":
      "Organizar a formação na empresa, estruturando planos de formação anuais ou plurianuais e, relativamente a estes, assegurar o direito a informação e consulta dos trabalhadores e dos seus representantes",
    "artigo 131.º, n.º 10":
      "Constitui contra-ordenação grave a violação do disposto nos n.os 1, 2 ou 5.",
    "artigo 131.º, n.º 3":
      "A formação referida no número anterior pode ser desenvolvida pelo empregador, por entidade formadora certificada para o efeito ou por estabelecimento de ensino reconhecido pelo ministério competente e dá lugar à emissão de certificado e a registo na Caderneta Individual de Competências",
    "artigo 131.º, n.º 5":
      "O empregador deve assegurar, em cada ano, formação contínua a pelo menos 10 % dos trabalhadores da empresa.",
    "artigo 131.º, n.º 6":
      "O empregador pode antecipar até dois anos ou, desde que o plano de formação o preveja, diferir por igual período, a efectivação da formação anual … imputando-se a formação realizada ao cumprimento da obrigação mais antiga.",
    "artigo 131.º, n.º 7":
      "é de cinco anos no caso de frequência de processo de reconhecimento, validação e certificação de competências",
    "artigo 132.º, n.os 1 e 6":
      "As horas de formação previstas no n.º 2 do artigo anterior, que não sejam asseguradas pelo empregador até ao termo dos dois anos posteriores ao seu vencimento, transformam-se em crédito de horas em igual número para formação por iniciativa do trabalhador. … cessa passados três anos sobre a sua constituição.",
    "artigo 133.º":
      "A área da formação contínua é determinada por acordo ou, na falta deste, pelo empregador, caso em que deve coincidir ou ser afim com a actividade prestada pelo trabalhador.",
    "artigo 134.º":
      "Cessando o contrato de trabalho, o trabalhador tem direito a receber a retribuição correspondente ao número mínimo anual de horas de formação que não lhe tenha sido proporcionado",
  },
  id: "codigo-do-trabalho-131",
  name: "Código do Trabalho",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Código do Trabalho, Lei n.º 7/2009, de 12 de fevereiro, formação nos artigos 130.º a 134.º",
  url: "https://files.diariodarepublica.pt/1s/2009/02/03000/0092601029.pdf",
};

/** The gazette prints a change on its own, and this one raised the hours from 35 to 40. */
export const PORTUGAL_LABOR_CODE_HOURS: OfficialText = {
  articles: {
    "artigo 131.º, n.º 2":
      "O trabalhador tem direito, em cada ano, a um número mínimo de quarenta horas de formação contínua ou, sendo contratado a termo por período igual ou superior a três meses, a um número mínimo de horas proporcional à duração do contrato nesse ano.",
  },
  id: "codigo-do-trabalho-horas",
  name: "Código do Trabalho, Lei 93/2019",
  place: PLACE,
  readOn: READ_ON,
  title: "Lei n.º 93/2019, de 4 de setembro, que altera o Código do Trabalho",
  url: "https://files.diariodarepublica.pt/1s/2019/09/16900/0003500051.pdf",
};

export const PORTUGAL_TRAINING_PLAN: OfficialText = {
  articles: {
    "artigo 13.º":
      "O empregador deve elaborar o plano de formação, anual ou plurianual, com base no diagnóstico das necessidades de qualificação dos trabalhadores. … O disposto nos números anteriores não se aplica às microempresas.",
    "artigo 14.º, n.º 2":
      "podem emitir parecer sobre o diagnóstico de necessidades de qualificação e o projecto de plano de formação, no prazo de 15 dias.",
  },
  id: "lei-105-2009",
  name: "Lei 105/2009",
  place: PLACE,
  readOn: READ_ON,
  title: "Lei n.º 105/2009, de 14 de setembro, que regulamenta o Código do Trabalho",
  url: "https://files.diariodarepublica.pt/1s/2009/09/17800/0624706254.pdf",
};

export const PORTUGAL_TRAINING_NOTE: OfficialText = {
  articles: {
    "conclusões, certificação":
      "Para ministrar formação profissional contínua, o empregador não tem de ser uma entidade certificada, ou recorrer a uma, bastando apenas ter qualificações e/ou conhecimentos técnicos ou profissionais comprovados para o efeito",
    "conclusões, comprovativo":
      "Relativamente à ação de formação que não pressuponha conclusão com aproveitamento, nomeadamente, seminários, conferência ou workshops, o respetivo comprovativo não tem de seguir o modelo formal de certificado de formação profissional",
    "conclusões, registo":
      "deverá ser o próprio a assegurar esse registo através da plataforma SIGO. … A formação promovida pelo empregador deverá ser objeto de registo individual na empresa, contendo a identificação do formador, conteúdo da formação, duração da formação, local de realização, entre outros elementos.",
  },
  id: "act-nota-tecnica-15",
  name: "ACT, Nota Técnica 15",
  place: PLACE,
  readOn: READ_ON,
  title: "ACT, Nota Técnica n.º 15, agosto de 2026, formação profissional contínua",
  url: "https://portal.act.gov.pt/AnexosPDF/Notas%20t%C3%A9cnicas/Nota%20T%C3%A9cnica_015_Forma%C3%A7%C3%A3o%20profissional%20cont%C3%ADnua%20no%20C%C3%B3digo%20do%20Trabalho.pdf",
};

export const PORTUGAL_MONEY: OfficialText = {
  articles: {
    "artigo 55.º, n.º 2":
      "As entidades obrigadas asseguram que são ministradas às pessoas referidas no número anterior ações específicas e regulares de formação adequadas a cada setor de atividade",
    "artigo 55.º, n.º 3":
      "No caso de colaboradores recém-admitidos cujas funções relevem diretamente no âmbito da prevenção do branqueamento de capitais e do financiamento do terrorismo, as entidades obrigadas, imediatamente após a respetiva admissão, proporcionam-lhes formação adequada",
    "artigo 55.º, n.º 5":
      "As entidades obrigadas mantêm registos atualizados e completos das ações de formação internas ou externas realizadas",
  },
  id: "portugal-money-laundering",
  name: "Lei 83/2017",
  place: PLACE,
  readOn: READ_ON,
  title: "Lei n.º 83/2017, de 18 de agosto, combate ao branqueamento de capitais",
  url: "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?nid=2750&tabela=leis",
};

export const PORTUGAL_RGPC: OfficialText = {
  articles: {
    "art. 2.º, n.º 1, e art. 9.º, n.os 1 e 2":
      "O presente regime é aplicável às pessoas coletivas com sede em Portugal que empreguem 50 ou mais trabalhadores … As entidades abrangidas asseguram a realização de programas de formação interna a todos os seus dirigentes e trabalhadores, com vista a que estes conheçam e compreendam as políticas e procedimentos de prevenção da corrupção e infrações conexas implementados. … O conteúdo e a frequência da formação dos dirigentes e trabalhadores têm em conta a diferente exposição dos dirigentes e trabalhadores aos riscos identificados.",
    "art. 9.º, n.º 3":
      "As horas da formação prevista no n.º 1 contam como horas de formação contínua que o empregador deve assegurar ao trabalhador.",
  },
  id: "portugal-rgpc",
  name: "RGPC, Decreto-Lei 109-E/2021",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Regime geral da prevenção da corrupção, anexo ao Decreto-Lei n.º 109-E/2021, de 9 de dezembro",
  url: "https://files.diariodarepublica.pt/1s/2021/12/23701/0001900042.pdf",
};
