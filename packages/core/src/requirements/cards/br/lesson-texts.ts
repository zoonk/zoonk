/** Pages our lessons stand on beyond what the law itself asks: a phone, a deadline, a crime's own article. */
import { type Requirement } from "../../requirement-contract";

type OfficialText = Requirement["texts"][number];

const PLANALTO = "https://www.planalto.gov.br/ccivil_03";

export const PENAL_CODE: OfficialText = {
  id: "codigo-penal",
  name: "Código Penal",
  readOn: "2026-12-24",
  title: "Decreto-Lei nº 2.848, de 7 de dezembro de 1940 (Código Penal)",
  url: `${PLANALTO}/decreto-lei/del2848compilado.htm`,
};

export const CONSTITUTION: OfficialText = {
  id: "constituicao",
  name: "Constituição",
  readOn: "2026-12-24",
  title: "Constituição da República Federativa do Brasil de 1988",
  url: `${PLANALTO}/constituicao/constituicao.htm`,
};

export const LEI_9029: OfficialText = {
  id: "lei-9029",
  name: "Lei 9.029",
  readOn: "2026-12-24",
  title: "Lei nº 9.029, de 13 de abril de 1995",
  url: `${PLANALTO}/leis/l9029.htm`,
};

export const LEI_7716: OfficialText = {
  id: "lei-7716",
  name: "Lei 7.716",
  readOn: "2026-12-24",
  title: "Lei nº 7.716, de 5 de janeiro de 1989",
  url: `${PLANALTO}/leis/l7716.htm`,
};

export const LEI_13146: OfficialText = {
  id: "lei-13146",
  name: "Estatuto da Pessoa com Deficiência",
  readOn: "2026-12-24",
  title: "Lei nº 13.146, de 6 de julho de 2015",
  url: `${PLANALTO}/_ato2015-2018/2015/lei/l13146.htm`,
};

export const TST_MORAL: OfficialText = {
  id: "tst-assedio-moral",
  name: "TST sobre assédio moral",
  readOn: "2026-12-24",
  title: "Tribunal Superior do Trabalho: Assédio Moral",
  url: "https://www.tst.jus.br/assedio-moral",
};

export const TST_SEXUAL: OfficialText = {
  id: "tst-assedio-sexual",
  name: "TST sobre assédio sexual",
  readOn: "2026-12-24",
  title: "Tribunal Superior do Trabalho: Assédio Sexual",
  url: "https://www.tst.jus.br/assedio-sexual",
};

export const LEI_13608: OfficialText = {
  id: "lei-13608",
  name: "Lei 13.608",
  readOn: "2026-12-24",
  title: "Lei nº 13.608, de 10 de janeiro de 2018",
  url: `${PLANALTO}/_ato2015-2018/2018/lei/l13608.htm`,
};

export const CGU_REPORTING: OfficialText = {
  id: "cgu-denunciante",
  name: "CGU sobre quem denuncia",
  readOn: "2026-12-24",
  title: "Controladoria-Geral da União: Proteção ao Denunciante",
  url: "https://www.gov.br/cgu/pt-br/centrais-de-conteudo/campanhas/integridade-publica/protecao-ao-denunciante",
};

export const NR_23: OfficialText = {
  id: "nr-23",
  name: "NR-23",
  readOn: "2026-12-24",
  title: "NR-23 - Proteção contra incêndios",
  url: "https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/arquivos/normas-regulamentadoras/nr-23-atualizada-2022.pdf",
};

export const SAMU: OfficialText = {
  id: "samu-192",
  name: "SAMU 192",
  readOn: "2026-12-24",
  title: "Ministério da Saúde: Serviço de Atendimento Móvel de Urgência",
  url: "https://www.gov.br/saude/pt-br/composicao/saes/samu-192",
};

export const SECOM_SCREENING: OfficialText = {
  id: "secom-rastreamento-2026",
  name: "Governo Federal sobre os exames",
  readOn: "2026-12-24",
  title:
    "Agentes comunitários de saúde ajudam mulheres no rastreamento e prevenção aos cânceres de mama e do colo do útero",
  url: "https://www.gov.br/secom/pt-br/acompanhe-a-secom/noticias/2026/11/agentes-comunitarios-de-saude-ajudam-mulheres-no-rastreamento-e-prevencao-aos-canceres-de-mama-e-do-colo-do-utero",
};
