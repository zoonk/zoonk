import { type LawWithoutCourse } from "../../requirement-contract";

type OfficialText = LawWithoutCourse["texts"][number];

const READ_ON = "2026-12-26";

const COMMITTEE =
  "https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente";

const IN_FORCE = `${COMMITTEE}/normas-regulamentadora/normas-regulamentadoras-vigentes`;
const FILES = `${COMMITTEE}/arquivos/normas-regulamentadoras`;
const PLANALTO = "https://www.planalto.gov.br/ccivil_03";
const SAO_PAULO = "https://www.al.sp.gov.br/repositorio/legislacao";

function text(id: string, name: string, title: string, url: string): OfficialText {
  return { id, name, readOn: READ_ON, title, url };
}

export const NR_10 = text(
  "nr-10",
  "NR-10",
  "NR-10 - Segurança em instalações e serviços em eletricidade",
  `${FILES}/nr-10-atualizada-2019-1.pdf`,
);

export const NR_10_NEXT = text(
  "nr-10-2027",
  "NR-10, a partir de junho de 2027",
  "NR-10, texto da Portaria MTE nº 737, de 29 de maio de 2026",
  `${IN_FORCE}/nr-10-atualizada-2026-1.pdf`,
);

export const NR_20 = text(
  "nr-20",
  "NR-20",
  "NR-20 - Segurança e saúde no trabalho com inflamáveis e combustíveis",
  `${IN_FORCE}/nr-20-atualizada-2025.pdf`,
);

export const NR_26 = text(
  "nr-26",
  "NR-26",
  "NR-26 - Sinalização e identificação de segurança",
  `${FILES}/nr-26-atualizada-2022.pdf`,
);

export const NR_32 = text(
  "nr-32",
  "NR-32",
  "NR-32 - Segurança e saúde no trabalho em serviços de saúde",
  `${IN_FORCE}/nr-32-atualizada-2023-1.pdf`,
);

export const RDC_63 = text(
  "rdc-63",
  "RDC 63",
  "RDC nº 63, de 25 de novembro de 2011, boas práticas para serviços de saúde",
  "https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2011/rdc0063_25_11_2011.html",
);

export const LEI_13722 = text(
  "lei-13722",
  "Lei 13.722",
  "Lei nº 13.722, de 4 de outubro de 2018, primeiros socorros em escolas",
  `${PLANALTO}/_ato2015-2018/2018/lei/l13722.htm`,
);

export const LEI_14786 = text(
  "lei-14786",
  "Lei 14.786",
  "Lei nº 14.786, de 28 de dezembro de 2023, protocolo “Não é Não”",
  `${PLANALTO}/_ato2023-2026/2023/lei/l14786.htm`,
);

export const SP_LEI_17635 = text(
  "sp-lei-17635",
  "Lei 17.635 de São Paulo",
  "Lei nº 17.635, de 17 de fevereiro de 2023, do Estado de São Paulo",
  `${SAO_PAULO}/lei/2023/lei-17635-17.02.2023.html`,
);

export const SP_DECRETO_67856 = text(
  "sp-decreto-67856",
  "Decreto 67.856 de São Paulo",
  "Decreto nº 67.856, de 1º de agosto de 2023, do Estado de São Paulo",
  `${SAO_PAULO}/decreto/2023/decreto-67856-01.08.2023.html`,
);
