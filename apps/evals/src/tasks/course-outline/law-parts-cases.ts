import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type CourseOutlineParams } from "@zoonk/ai/tasks/curriculum/course-outline";
import { type CourseOutlineExpected } from "./scorer";

/** As a notice asks them: by the number of each part, with nothing that says what it's about. */
const NUMBERED_SKILLS: NonNullable<CourseOutlineParams["requiredSkills"]> = [
  {
    area: "Legislação Interna",
    description:
      "Aplicar as disposições do Tomo I, Capítulo II, Seção I, subseções I e II, das Normas da Corregedoria Geral da Justiça de São Paulo.",
    key: "s1",
    name: "Aplicar normas correcionais do Capítulo II",
  },
  {
    area: "Legislação Interna",
    description:
      "Aplicar as disposições do Tomo I, Capítulo III, seções I, II, V, VI e VII, das Normas da Corregedoria Geral da Justiça de São Paulo.",
    key: "s2",
    name: "Aplicar normas iniciais do Capítulo III",
  },
  {
    area: "Legislação Interna",
    description:
      "Aplicar as disposições do Tomo I, Capítulo III, Seção VIII, subseções I, II e III, das Normas da Corregedoria Geral da Justiça de São Paulo.",
    key: "s3",
    name: "Aplicar a Seção VIII do Capítulo III",
  },
  {
    area: "Legislação Interna",
    description:
      "Aplicar as disposições do Tomo I, Capítulo III, seções IX a XIII, das Normas da Corregedoria Geral da Justiça de São Paulo.",
    key: "s4",
    name: "Aplicar as seções IX a XIII",
  },
  {
    area: "Legislação Interna",
    description:
      "Aplicar as disposições do Tomo I, Capítulo III, seções XIV a XIX, das Normas da Corregedoria Geral da Justiça de São Paulo.",
    key: "s5",
    name: "Aplicar as seções XIV a XIX",
  },
  {
    area: "Legislação Interna",
    description:
      "Aplicar as disposições do Tomo I, Capítulo XI, seções I a IV, das Normas da Corregedoria Geral da Justiça de São Paulo.",
    key: "s6",
    name: "Aplicar normas iniciais do Capítulo XI",
  },
  {
    area: "Legislação Interna",
    description:
      "Aplicar as disposições do Tomo I, Capítulo XI, seções V a VII, das Normas da Corregedoria Geral da Justiça de São Paulo.",
    key: "s7",
    name: "Aplicar normas finais do Capítulo XI",
  },
];

/**
 * The table of parts of São Paulo's court service rules, as the app reads it from their text:
 * chapters II, III and XI, and the start of chapter IV, whose sections repeat the same numbers.
 */
const COURT_RULE_PARTS = [
  "CAPÍTULO II DA FUNÇÃO CORRECIONAL Seção I Das Atribuições: Art. 5º – Art. 5º",
  "Subseção I Da Corregedoria Permanente e Das Correições Ordinárias, Extraordinárias e Visitas Correcionais: Art. 6º – Art. 14",
  "Subseção II Das Apurações Preliminares, Sindicâncias e Processos Administrativos: Art. 15 – Art. 18",
  "Subseção III Do Pedido de Providências: Art. 19 – Art. 19",
  "Seção II Dos Livros e Classificadores Obrigatórios: Art. 20 – Art. 25",
  "CAPÍTULO III DOS OFÍCIOS DE JUSTIÇA EM GERAL Seção I Disposições Iniciais: Art. 26 – Art. 27-A",
  "Seção II Das Atribuições: Art. 28 – Art. 29",
  "Seção III Dos Escrivães Judiciais e Demais Servidores: Art. 30 – Art. 34",
  "Seção IV Dos Auxiliares da Justiça Não Serventuário2: Art. 35 – Art. 45",
  "Seção IV–A Das perícias médicas: Art. 45-A – Art. 45-E",
  "Subseção I9 Das teleperícias e perícias indiretas: Art. 45-F – Art. 45-K",
  "Subseção II1 Da quesitação unificada: Art. 45-L – Art. 45-L",
  "Subseção III11 Da comunicação com o IMESC: Art. 45-M – Art. 45-M",
  "Seção V Do Sistema Informatizado Oficial Subseção I Disposições Gerais: Art. 46 – Art. 48",
  "Subseção II Da Segurança do Sistema: Art. 49 – Art. 51",
  "Subseção III Do Cadastramento, Movimentação e Controle Eletrônico de Processos e Incidentes Processuais: Art. 52 – Art. 62",
  "Seção VI Dos Livros e Classificadores Obrigatórios Subseção I Dos Livros Obrigatórios: Art. 63 – Art. 74",
  "Subseção II Dos Classificadores Obrigatórios: Art. 75 – Art. 79",
  "Seção VII Da Escrituração: Art. 80 – Art. 86",
  "Seção VIII Da Ordem dos Serviços dos Processos em Geral Subseção I Da Autuação, Abertura de Volumes e Numeração de Feitos: Art. 87 – Art. 91",
  "Subseção II Da Recepção e Juntada de Petições, Dos Atos e Termos Judiciais e Das Cotas nos Autos: Art. 92 – Art. 96",
  "Subseção III Da Movimentação dos Autos: Art. 97 – Art. 99",
  "Subseção IV Do Controle de Prazos: Art. 100 – Art. 101",
  "Subseção V Da Remessa de Autos à Instância Superior: Art. 102 – Art. 102",
  "Seção IX Dos Papéis em Andamento ou Findos: Art. 103 – Art. 103",
  "Seção X Das Certidões: Art. 104 – Art. 104-A",
  "Seção XI Dos Mandados: Art. 105 – Art. 110",
  "Seção XII Dos Ofícios: Art. 111 – Art. 111",
  "Seção XIII Das Comunicações Oficiais, Transmissão de Informações Processuais e Prática de Atos Processuais por Meio Eletrônico: Art. 112 – Art. 121",
  "Subseção I Das Informações Eletrônicas Obtidas por Meio do Sistema Infojud7: Art. 121-A – Art. 121-C",
  "Seção XIV Das Cartas Precatórias, Rogatórias e Arbitrais1: Art. 122 – Art. 131",
  "Seção XV Das Intimações: Art. 132 – Art. 142",
  "Seção XVI Das Audiências em Geral Subseção I Disposições Gerais: Art. 143 – Art. 149-A",
  "Subseção II Da Gravação de Audiências: Art. 150 – Art. 156",
  "Subseção III Das Estações Passivas.3: Art. 156-A – Art. 156-A",
  "Seção XVII Da Consulta e da Carga dos Autos: Art. 157 – Art. 169",
  "Seção XVIII Do Desentranhamento de Peças e Documentos dos Autos: Art. 170 – Art. 175",
  "Seção XIX Do Arquivamento, Rearquivamento, Desarquivamento de Processos e Pesquisa Histórica de Acervo Arquivado7 Subseção I Disposições Gerais8: Art. 176 – Art. 183",
  "Subseção II Do Arquivamento9: Art. 184 – Art. 185",
  "Subseção III Do Rearquivamento9: Art. 186 – Art. 187",
  "Subseção IV Do Desarquivamento6: Art. 188 – Art. 189",
  "Subseção V Da Pesquisa Histórica3: Art. 189-A – Art. 189-G",
  "CAPÍTULO IV DOS OFÍCIOS DE JUSTIÇA EM ESPÉCIE DOS OFÍCIOS DE JUSTIÇA CÍVEL Seção I Dos Livros do Ofício de Justiça Cível: Art. 190 – Art. 191",
  "Seção II Da Autuação: Art. 192 – Art. 193",
  "Seção III Dos Atos Processuais Gerais e Específicos Subseção I Disposição inicial: Art. 194 – Art. 194",
  "Subseção II Dos Atos Meramente Ordinatórios: Art. 195 – Art. 196",
  "Subseção III Da Remessa dos Autos ao Partidor: Art. 197 – Art. 197",
  "Subseção IV Das Perícias: Art. 198 – Art. 202",
  "Subseção V Das Cartas Precatórias no Juízo Cível: Art. 203 – Art. 207",
  "Subseção VI Das Providências Adotadas após o Julgamento dos Agravos de Instrumento e dos Conflitos de Competência: Art. 208 – Art. 213",
  "Subseção VII Da Pendência de Mandados de Segurança e Recursos Incidentais na Extinção de Processos: Art. 214 – Art. 214",
  "Subseção VIII Do Aditamento e da Certificação nos procedimentos de tutela provisória de urgência em caráter antecedente5: Art. 215 – Art. 215-A",
  "Subseção IX Da Multa Imposta em Razão da Reiteração de Embargos de Declaração Protelatórios: Art. 216 – Art. 216",
  "Subseção X Do Processo de Conversão de Separação Judicial em Divórcio: Art. 217 – Art. 217",
  "Subseção XI Da Solicitação de Informações sobre a Existência de Testamentos ao Colégio Notarial do Brasil: Art. 218 – Art. 218",
  "Subseção XII Dos Alvarás Judiciais Requeridos em Processos de Inventário e Arrolamento: Art. 219 – Art. 220",
  "CAPÍTULO XI1 Prov. 21/2014 DO PROCESSO ELETRÔNICO Seção I Do Sistema de Processamento Eletrônico: Art. 1.189 – Art. 1.195",
  "Seção II Do Peticionamento Eletrônico Subseção I Disposições Gerais: Art. 1.196 – Art. 1.201",
  "Subseção II Da Indisponibilidade do Sistema: Art. 1.202 – Art. 1.205-D",
  "Subseção III Das Exceções ao Peticionamento Eletrônico: Art. 1.206 – Art. 1.208",
  "Seção III Da Distribuição: Art. 1.209 – Art. 1.219",
  "Seção IV Do Protocolo de Petições Intermediárias: Art. 1.220 – Art. 1.223",
  "Seção V Da Consulta às Movimentações Processuais e Decisões: Art. 1.224 – Art. 1.227",
  "Seção VI Da Tramitação dos Processos Eletrônicos Subseção I Disposição inicial: Art. 1.228 – Art. 1.228",
  "Subseção II Das Providências Gerais: Art. 1.229 – Art. 1.236",
  "Subseção III Da Elaboração de Expedientes pelo Ofício de Justiça: Art. 1.237 – Art. 1.239",
  "Subseção IV Dos Termos de Conclusão e Vista: Art. 1.240 – Art. 1.242",
  "Subseção V Do Cumprimento de Ordens Judiciais: Art. 1.243 – Art. 1.243",
  "Subseção VI Da Publicidade de Expedientes e Movimentações: Art. 1.244 – Art. 1.244",
  "Subseção VII Das Citações, Intimações e Notificações: Art. 1.245 – Art. 1.249",
  "Subseção VIII Da Contagem e do Controle de Prazos: Art. 1.250 – Art. 1.255",
  "Subseção IX Da Juntada de Petições Intermediárias: Art. 1.256 – Art. 1.257",
  "Subseção IX-A3 Da Triagem de Petições Juntadas4: Art. 1.257-A – Art. 1.257-A",
  "Subseção X Da Digitalização e Da Guarda de Petições e Documentos: Art. 1.258 – Art. 1.260",
  "Subseção XI Da Nomeação dos Peritos e Demais Auxiliares da Justiça Não Serventuários e da Entrega dos Laudos Técnicos: Art. 1.261 – Art. 1.262",
  "Subseção XII Das Informações Obtidas por Meio do Infojud, Bacenjud, Renajud e Outros Similares: Art. 1.263 – Art. 1.264",
  "Subseção XIII Da Expedição de Mandados de Levantamento: Art. 1.265 – Art. 1.265",
  "Subseção XIV Da Prática de Atos Processuais Mediante a Utilização de Sistema de Fac-Símile: Art. 1.266 – Art. 1.266",
  "Subseção XV Das Audiências: Art. 1.267 – Art. 1.271",
  "Subseção XVI Das Sentenças: Art. 1.272 – Art. 1.272",
  "Subseção XVII Dos Formais de Partilha e Cartas de Sentença: Art. 1.273 – Art. 1.273-A",
  "Subseção XVIII Das Decisões Terminativas de Notificações, Interpelações e Protestos: Art. 1.274 – Art. 1.274",
  "Subseção XIX Do Envio e Recebimento de Recursos: Art. 1.275 – Art. 1.276",
  "Subseção XX Das Providências Adotadas após o Julgamento dos Agravos de Instrumento e Conflitos de Competência: Art. 1.277 – Art. 1.277",
  "Subseção XXI Do Cadastramento de Incidentes e Ações Dependentes: Art. 1.278 – Art. 1.278",
  "Subseção XXII Da Redistribuição de Processos Eletrônicos: Art. 1.279 – Art. 1.280-A",
  "Subseção XXIII Do Desentranhamento: Art. 1.281 – Art. 1.281",
  "Subseção XXIV Das Cópias Pagas de Peças Processuais de Processos Eletrônicos: Art. 1.282 – Art. 1.282",
  "Subseção XXV Do Arquivamento e Desarquivamento: Art. 1.283 – Art. 1.284",
  "Subseção XXVI3 Do cumprimento de sentença: Art. 1.285 – Art. 1.289",
  "Seção VII10 Dos Precatórios e das Requisições de Pequeno Valor1 Subseção I2 Do processamento dos ofícios requisitórios3: Art. 1.290 – Art. 1.294",
  "Subseção II8 Do Processamento na Capital9: Art. 1.295 – Art. 1.299",
  "Subseção III8 Das Comunicações Obrigatórias à DEPRE9: Art. 1.300 – Art. 1.301",
].join("\n");

const INPUT: OptionalCountry<CourseOutlineParams> = {
  courseTitle: "Organização Judiciária",
  exams: [
    {
      name: "Concurso TJSP",
      style: "multipleChoice (5 options): Questões de múltipla escolha com 5 alternativas cada.",
    },
  ],
  language: "pt",
  level: "intermediate",
  otherLevelChapters: ["Teletrabalho no TJSP", "Governança e utilização do eproc"],
  requiredSkills: NUMBERED_SKILLS,
  withoutTools: true,
};

const EXPECTATIONS = `
  - MUST be in Brazilian Portuguese
  - The required skills name parts of a court's service rules by number alone ("Capítulo III, Seção VIII"). Every chapter and lesson says what the part regulates, so a learner knows what they will study ("Autuação e numeração dos autos"), never the part's number or "procedures of section XIV"
  - Each chapter that teaches them names the rules and whose they are in its title, since the lesson's writer looks the rules up by it; lessons don't repeat that name
  - Descriptions say what a candidate settles about the matter, with no remark about missing text or what should be checked
`;

export const LAW_PARTS_CASES: TestCase<
  CourseOutlineExpected,
  OptionalCountry<CourseOutlineParams>
>[] = [
  {
    expectations: `
      ${EXPECTATIONS}
      - LAWS has the rules' table of parts: every section the skills name is taught under its own matter, and none of chapter IV (civil and tax court offices), which no skill names
    `,
    expected: {
      lawName: "Corregedoria",
      teaches: [
        "precatória",
        "intimaç",
        "audiência",
        "certid",
        "mandado",
        "desentranhamento",
        "correiç",
      ],
    },
    id: "pt-regras-do-tribunal-com-o-texto",
    userInput: {
      ...INPUT,
      laws: [
        { name: "Normas de Serviço da Corregedoria Geral da Justiça", parts: COURT_RULE_PARTS },
      ],
    },
  },
  {
    expectations: `
      ${EXPECTATIONS}
      - The rules' text couldn't be read: fewer lessons, each on a matter the skills' words or the rules' subject make certain, are better than one per section
    `,
    expected: { lawName: "Corregedoria" },
    id: "pt-regras-do-tribunal-sem-o-texto",
    userInput: INPUT,
  },
];
