import { type Requirement } from "../../requirement-contract";

type OfficialText = Requirement["texts"][number];

const PLANALTO = "https://www.planalto.gov.br/ccivil_03";

const NRS =
  "https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/normas-regulamentadora/normas-regulamentadoras-vigentes";

const ANPD = "https://www.gov.br/anpd/pt-br";
const ANVISA = "https://bvsms.saude.gov.br/bvs/saudelegis/anvisa";
const CERT = "https://cartilha.cert.br/fasciculos";

export const LEI_14457: OfficialText = {
  id: "lei-14457",
  name: "Lei 14.457",
  readOn: "2026-12-23",
  title: "Lei nº 14.457, de 21 de setembro de 2022",
  url: `${PLANALTO}/_ato2019-2022/2022/lei/l14457.htm`,
};

export const LGPD: OfficialText = {
  id: "lgpd",
  name: "LGPD",
  readOn: "2026-12-23",
  title: "Lei nº 13.709, de 14 de agosto de 2018 (Lei Geral de Proteção de Dados Pessoais)",
  url: `${PLANALTO}/_ato2015-2018/2018/lei/l13709.htm`,
};

export const LEI_12846: OfficialText = {
  id: "lei-12846",
  name: "Lei Anticorrupção",
  readOn: "2026-12-23",
  title: "Lei nº 12.846, de 1º de agosto de 2013",
  url: `${PLANALTO}/_ato2011-2014/2013/lei/l12846.htm`,
};

export const LEI_14133: OfficialText = {
  id: "lei-14133",
  name: "Lei 14.133",
  readOn: "2026-12-23",
  title: "Lei nº 14.133, de 1º de abril de 2021 (Lei de Licitações e Contratos Administrativos)",
  url: `${PLANALTO}/_ato2019-2022/2021/lei/l14133.htm`,
};

export const DECRETO_11129: OfficialText = {
  id: "decreto-11129",
  name: "Decreto 11.129",
  readOn: "2026-12-23",
  title: "Decreto nº 11.129, de 11 de julho de 2022",
  url: `${PLANALTO}/_ato2019-2022/2022/decreto/d11129.htm`,
};

export const DECRETO_10889: OfficialText = {
  id: "decreto-10889",
  name: "Decreto 10.889",
  readOn: "2026-12-23",
  title: "Decreto nº 10.889, de 9 de dezembro de 2021",
  url: `${PLANALTO}/_ato2019-2022/2021/decreto/d10889.htm`,
};

export const LEI_15377: OfficialText = {
  id: "lei-15377",
  name: "Lei 15.377",
  readOn: "2026-12-23",
  title: "Lei nº 15.377, de 2 de abril de 2026",
  url: `${PLANALTO}/_ato2023-2026/2026/lei/l15377.htm`,
};

export const CLT: OfficialText = {
  id: "clt",
  name: "CLT",
  readOn: "2026-12-23",
  title: "Decreto-Lei nº 5.452, de 1º de maio de 1943 (Consolidação das Leis do Trabalho)",
  url: `${PLANALTO}/decreto-lei/del5452compilado.htm`,
};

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

export const NR_1: OfficialText = {
  id: "nr-1",
  name: "NR-1",
  readOn: "2026-12-23",
  title: "NR-1 - Disposições gerais e gerenciamento de riscos ocupacionais",
  url: `${NRS}/nr-01-atualizada-2025-i-3.pdf`,
};

export const NR_5: OfficialText = {
  id: "nr-5",
  name: "NR-5",
  readOn: "2026-12-23",
  title: "NR-5 - Comissão Interna de Prevenção de Acidentes e de Assédio (CIPA)",
  url: `${NRS}/NR05atualizada2023.pdf`,
};

export const NR_6: OfficialText = {
  id: "nr-6",
  name: "NR-6",
  readOn: "2026-12-23",
  title: "NR-6 - Equipamentos de proteção individual (EPI)",
  url: `${NRS}/nr-06-atualizada-2025-ii.pdf`,
};

export const NR_11: OfficialText = {
  id: "nr-11",
  name: "NR-11",
  readOn: "2026-12-23",
  title: "NR-11 - Transporte, movimentação, armazenagem e manuseio de materiais",
  url: `${NRS}/nr-11-atualizada-2016.pdf`,
};

export const NR_12: OfficialText = {
  id: "nr-12",
  name: "NR-12",
  readOn: "2026-12-23",
  title: "NR-12 - Segurança no trabalho em máquinas e equipamentos",
  url: `${NRS}/nr-12-atualizada-2025.pdf`,
};

export const NR_17_CHECKOUT: OfficialText = {
  id: "nr-17-1",
  name: "NR-17, Anexo I",
  readOn: "2026-12-23",
  title: "NR-17 - Anexo I - Trabalho dos operadores de checkout",
  url: `${NRS}/nr-17-anexo-i-checkout-atualizado-2023.pdf`,
};

export const NR_17_CALL_CENTER: OfficialText = {
  id: "nr-17-2",
  name: "NR-17, Anexo II",
  readOn: "2026-12-23",
  title: "NR-17 - Anexo II - Trabalho em teleatendimento/telemarketing",
  url: `${NRS}/nr-17-anexo-ii-teleatendimento-atualizado-2023.pdf`,
};

export const NR_18: OfficialText = {
  id: "nr-18",
  name: "NR-18",
  readOn: "2026-12-23",
  title: "NR-18 - Segurança e saúde no trabalho na indústria da construção",
  url: `${NRS}/NR18atualizada2026I.pdf`,
};

export const NR_35: OfficialText = {
  id: "nr-35",
  name: "NR-35",
  readOn: "2026-12-23",
  title: "NR-35 - Trabalho em altura",
  url: `${NRS}/nr-35-atualizada-2025-1.pdf`,
};

export const RDC_216: OfficialText = {
  id: "rdc-216",
  name: "RDC 216",
  readOn: "2026-12-23",
  title: "Resolução RDC nº 216, de 15 de setembro de 2004",
  url: `${ANVISA}/2004/res0216_15_09_2004.html`,
};

export const RDC_52: OfficialText = {
  id: "rdc-52",
  name: "RDC 52",
  readOn: "2026-12-23",
  title: "Resolução RDC nº 52, de 29 de setembro de 2014",
  url: `${ANVISA}/2014/rdc0052_29_09_2014.html`,
};

export const CMN_4893: OfficialText = {
  id: "cmn-4893",
  name: "Resolução CMN 4.893",
  readOn: "2026-12-23",
  title: "Resolução CMN nº 4.893, de 26 de fevereiro de 2021",
  url: "https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893",
};

export const ANPD_SMALL_AGENTS: OfficialText = {
  id: "anpd-resolucao-2",
  name: "Resolução 2 da ANPD",
  readOn: "2026-12-23",
  title: "Resolução CD/ANPD nº 2, de 27 de janeiro de 2022",
  url: `${ANPD}/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022`,
};

export const ANPD_INCIDENTS: OfficialText = {
  id: "anpd-resolucao-15",
  name: "Resolução 15 da ANPD",
  readOn: "2026-12-23",
  title: "Resolução CD/ANPD nº 15, de 24 de abril de 2024",
  url: "https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024",
};

export const ANPD_SECURITY_GUIDE: OfficialText = {
  id: "anpd-guia-seguranca",
  name: "Guia de segurança da ANPD",
  readOn: "2026-12-23",
  title:
    "Guia orientativo sobre segurança da informação para agentes de tratamento de pequeno porte",
  url: `${ANPD}/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_seguranca_da_informacao_para_atpps___defeso_eleitoral.pdf/@@display-file/file`,
};

export const CERT_SCAMS: OfficialText = {
  id: "cert-golpes",
  name: "Cartilha do CERT.br sobre golpes",
  readOn: "2026-12-23",
  title: "Cartilha de Segurança para Internet - Golpes: Não se Deixe Enganar",
  url: `${CERT}/golpes/fasciculo-golpes.pdf`,
};

export const CERT_SIGN_IN: OfficialText = {
  id: "cert-autenticacao",
  name: "Cartilha do CERT.br sobre senhas",
  readOn: "2026-12-23",
  title: "Cartilha de Segurança para Internet - Autenticação",
  url: `${CERT}/autenticacao/fasciculo-autenticacao.pdf`,
};

export const CERT_AI: OfficialText = {
  id: "cert-ia",
  name: "Cartilha do CERT.br sobre IA",
  readOn: "2026-12-23",
  title: "Cartilha de Segurança para Internet - Inteligência Artificial",
  url: `${CERT}/ia/fasciculo-ia.pdf`,
};

export const HEALTH_HPV: OfficialText = {
  id: "saude-hpv",
  name: "Ministério da Saúde: HPV",
  readOn: "2026-12-23",
  title: "HPV",
  url: "https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/h/hpv",
};

export const HEALTH_BREAST: OfficialText = {
  id: "saude-mama",
  name: "Ministério da Saúde: câncer de mama",
  readOn: "2026-12-23",
  title: "Câncer de mama",
  url: "https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/c/cancer-de-mama",
};

export const HEALTH_PROSTATE: OfficialText = {
  id: "saude-prostata",
  name: "Ministério da Saúde: câncer de próstata",
  readOn: "2026-12-23",
  title: "Câncer de próstata",
  url: "https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/c/cancer-de-prostata",
};

export const HEALTH_VACCINES: OfficialText = {
  id: "saude-vacinas",
  name: "Ministério da Saúde: vacinas",
  readOn: "2026-12-23",
  title: "Calendário Nacional de Vacinação",
  url: "https://www.gov.br/saude/pt-br/vacinacao/calendario",
};
