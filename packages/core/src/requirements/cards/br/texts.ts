import { type Requirement } from "../../requirement-contract";

type OfficialText = Requirement["texts"][number];

const NRS =
  "https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/normas-regulamentadora/normas-regulamentadoras-vigentes";

export const LEI_14457: OfficialText = {
  id: "lei-14457",
  name: "Lei 14.457",
  readOn: "2026-12-23",
  title: "Lei nº 14.457, de 21 de setembro de 2022",
  url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14457.htm",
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
