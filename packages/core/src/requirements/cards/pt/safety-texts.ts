import { type OfficialText } from "../../requirement-contract";

const READ_ON = "2026-12-26";

const PLACE = { country: "PT" };

export const PORTUGAL_SAFETY: OfficialText = {
  articles: {
    "artigo 19.º, n.º 2":
      "a informação a que se refere o número anterior deve ser sempre disponibilizada ao trabalhador nos seguintes casos: … Admissão na empresa … Mudança de posto de trabalho ou de funções … Introdução de novos equipamentos de trabalho ou alteração dos existentes … Adoção de uma nova tecnologia",
    "artigo 20.º, n.º 1":
      "O trabalhador deve receber uma formação adequada no domínio da segurança e saúde no trabalho, tendo em atenção o posto de trabalho e o exercício de atividades de risco elevado.",
    "artigo 20.º, n.º 2":
      "Aos trabalhadores designados para se ocuparem de todas ou algumas das atividades de segurança e de saúde no trabalho deve ser assegurada, pelo empregador, a formação permanente para o exercício das respetivas funções.",
    "artigo 20.º, n.º 3":
      "o empregador deve formar, em número suficiente, tendo em conta a dimensão da empresa e os riscos existentes, os trabalhadores responsáveis pela aplicação das medidas de primeiros socorros, de combate a incêndios e de evacuação de trabalhadores, bem como facultar-lhes material adequado.",
    "artigo 20.º, n.º 4":
      "A formação dos trabalhadores da empresa sobre segurança e saúde no trabalho deve ser assegurada de modo a que não possa resultar prejuízo para os mesmos.",
    "artigo 20.º, n.º 6": "Constitui contraordenação grave a violação do disposto nos n.os 1 a 4.",
  },
  id: "portugal-safety",
  name: "Lei 102/2009",
  place: PLACE,
  readOn: READ_ON,
  title: "Lei n.º 102/2009, regime jurídico da promoção da segurança e saúde no trabalho",
  url: "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?nid=1158&tabela=leis",
};

export const PORTUGAL_SCREENS: OfficialText = {
  articles: {
    "artigo 8.º, n.º 2":
      "Antes do início da actividade, ou quando ocorram mudanças no posto de trabalho, os trabalhadores devem receber a formação adequada sobre a utilização dos equipamentos dotados de visor.",
  },
  id: "portugal-screens",
  name: "Decreto-Lei 349/93",
  place: PLACE,
  readOn: READ_ON,
  title: "Decreto-Lei n.º 349/93, de 1 de outubro, trabalho com equipamentos dotados de visor",
  url: "https://files.diariodarepublica.pt/1s/1993/10/231a00/55545556.pdf",
};

export const PORTUGAL_PROTECTION: OfficialText = {
  articles: {
    "artigo 6.º, alínea d)":
      "Assegurar a formação sobre a utilização dos equipamentos de protecção individual, organizando, se necessário, exercícios de segurança.",
  },
  id: "portugal-protective-equipment",
  name: "Decreto-Lei 348/93",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Decreto-Lei n.º 348/93, de 1 de outubro, utilização de equipamento de proteção individual",
  url: "https://files.diariodarepublica.pt/1s/1993/10/231a00/55535554.pdf",
};

export const PORTUGAL_EQUIPMENT: OfficialText = {
  articles: {
    "artigo 32.º, n.º 1":
      "Os equipamentos de trabalho automotores só podem ser conduzidos por trabalhadores devidamente habilitados.",
    "artigo 5.º":
      "o empregador deve tomar as medidas necessárias para que a sua utilização seja reservada a operador especificamente habilitado para o efeito",
    "artigo 8.º":
      "O empregador deve prestar aos trabalhadores e seus representantes para a segurança, higiene e saúde no trabalho a informação adequada sobre os equipamentos de trabalho utilizados.",
  },
  id: "portugal-work-equipment",
  name: "Decreto-Lei 50/2005",
  place: PLACE,
  readOn: READ_ON,
  title: "Decreto-Lei n.º 50/2005, de 25 de fevereiro, equipamentos de trabalho",
  url: "https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?nid=1772&tabela=leis",
};

export const PORTUGAL_CHEMICALS: OfficialText = {
  articles: {
    "artigo 16.º, n.º 1":
      "assegurar aos trabalhadores expostos aos riscos resultantes da presença de agentes químicos no local de trabalho",
    "artigo 16.º, n.º 2":
      "As precauções e medidas adequadas para os trabalhadores se protegerem no local de trabalho, incluindo as medidas de emergência respeitantes a agentes químicos perigosos",
    "artigo 16.º, n.º 3":
      "ser prestada de forma adequada, oralmente ou por escrito, nomeadamente através de formação individual dos trabalhadores … e ser periodicamente atualizada de modo a incluir qualquer alteração.",
    "artigo 16.º, n.º 4": "a formação incide sobre a alínea d) do mesmo número.",
    "artigo 16.º, n.º 5":
      "Constitui contraordenação grave a violação do disposto no presente artigo.",
  },
  id: "portugal-chemicals",
  name: "Decreto-Lei 24/2012",
  place: PLACE,
  readOn: READ_ON,
  title:
    "Decreto-Lei n.º 24/2012, agentes químicos no trabalho, na redação do Decreto-Lei n.º 203/2026",
  url: "https://files.diariodarepublica.pt/1s/2026/10/20500/0000300055.pdf",
};

export const PORTUGAL_INFECTIONS: OfficialText = {
  articles: {
    "artigo 17.º, n.º 1":
      "O empregador deve assegurar formação adequada aos trabalhadores e aos seus representantes para a segurança e saúde no trabalho, no início de uma atividade profissional que implique contactos com agentes biológicos.",
    "artigo 17.º, n.º 2":
      "A formação referida no número anterior deve ser adaptada à evolução dos riscos existentes e ao aparecimento de novos riscos, periodicamente atualizada",
  },
  id: "portugal-biological-agents",
  name: "Decreto-Lei 84/97",
  place: PLACE,
  readOn: READ_ON,
  title: "Decreto-Lei n.º 84/97, agentes biológicos no trabalho, republicado em dezembro de 2020",
  url: "https://files.diariodarepublica.pt/1s/2020/12/23801/0000200050.pdf",
};

export const PORTUGAL_NOISE: OfficialText = {
  articles: {
    "artigo 9.º":
      "aos trabalhadores expostos a níveis de ruído iguais ou acima dos valores de acção inferiores, assim como aos seus representantes para a segurança, higiene e saúde no trabalho, informação e, se necessário, formação adequada",
    "artigo 9.º, n.º 2":
      "ser periodicamente actualizada de modo a incluir qualquer alteração verificada.",
  },
  id: "portugal-noise",
  name: "Decreto-Lei 182/2006",
  place: PLACE,
  readOn: READ_ON,
  title: "Decreto-Lei n.º 182/2006, de 6 de setembro, exposição dos trabalhadores ao ruído",
  url: "https://files.diariodarepublica.pt/1s/2006/09/17200/65846593.pdf",
};
