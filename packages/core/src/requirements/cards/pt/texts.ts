import { type OfficialText } from "../../requirement-contract";

const READ_ON = "2026-12-26";

const PLACE = { country: "PT" };

export const PORTUGAL_LABOR_CODE: OfficialText = {
  articles: {
    "artigo 131.º, n.º 1":
      "Organizar a formação na empresa, estruturando planos de formação anuais ou plurianuais e, relativamente a estes, assegurar o direito a informação e consulta dos trabalhadores e dos seus representantes",
    "artigo 131.º, n.º 10":
      "Constitui contra-ordenação grave a violação do disposto nos n.os 1, 2 ou 5.",
    "artigo 131.º, n.º 2":
      "O trabalhador tem direito, em cada ano, a um número mínimo de quarenta horas de formação contínua ou, sendo contratado a termo por período igual ou superior a três meses, a um número mínimo de horas proporcional à duração do contrato nesse ano.",
    "artigo 131.º, n.º 3":
      "A formação referida no número anterior pode ser desenvolvida pelo empregador, por entidade formadora certificada para o efeito ou por estabelecimento de ensino reconhecido pelo ministério competente e dá lugar à emissão de certificado e a registo na Caderneta Individual de Competências",
    "artigo 131.º, n.º 5":
      "O empregador deve assegurar, em cada ano, formação contínua a pelo menos 10 /prct. dos trabalhadores da empresa.",
    "artigo 131.º, n.º 6":
      "O empregador pode antecipar até dois anos ou, desde que o plano de formação o preveja, diferir por igual período, a efectivação da formação anual a que se refere o n.º 2, imputando-se a formação realizada ao cumprimento da obrigação mais antiga.",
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
  title: "Código do Trabalho, artigos 130.º a 134.º, formação",
  url: "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?artigo_id=1047A0130&nid=1047&tabela=leis",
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
  url: "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?nid=2750&tabela=leis&artigo_id=2750A0055",
};

export const PORTUGAL_RGPC: OfficialText = {
  articles: {
    "art. 2.º, n.º 1, e art. 9.º, n.os 1 e 2":
      "O presente regime é aplicável às pessoas coletivas com sede em Portugal que empreguem 50 ou mais trabalhadores … As entidades abrangidas asseguram a realização de programas de formação interna a todos os seus dirigentes e trabalhadores … O conteúdo e a frequência da formação dos dirigentes e trabalhadores têm em conta a diferente exposição dos dirigentes e trabalhadores aos riscos identificados.",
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
