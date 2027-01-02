import { type TestCase } from "@/lib/types";
import { normalizeString } from "@zoonk/utils/string";
import {
  BCB_2026_AUDITOR_DOCUMENTS,
  BCB_2026_DATA_DISCIPLINES,
} from "../extract-exam-blueprint/test-cases";
import { type SubjectTopicsEvalInput } from "./generate";
import { type SubjectTopicsExpected } from "./task";

type TopicsCase = TestCase<SubjectTopicsExpected, SubjectTopicsEvalInput>;

export const TJPB_NOTICE = {
  title:
    "Edital nº 01/2026 - Concurso Público para Ingresso no Quadro de Pessoal do Tribunal de Justiça do Estado da Paraíba (retificado em 12/11/2026)",
  url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital-retificado-tjpb_11.11.pdf",
};

const GENERAL = "Módulo de Conhecimentos Gerais";
const SPECIFIC = "Módulo de Conhecimentos Específicos";

/** As the blueprint reading listed them (5 Dec 2026): 787 topics in all, too many for one answer. */
const TJPB_SUBJECTS = [
  { choiceGroup: null, group: GENERAL, name: "Língua Portuguesa" },
  { choiceGroup: null, group: GENERAL, name: "Ética e Gestão no Serviço Público" },
  { choiceGroup: null, group: GENERAL, name: "Noções de Informática e Proteção de Dados" },
  { choiceGroup: null, group: GENERAL, name: "Raciocínio Lógico e Matemático" },
  ...[
    "Judiciária",
    "Contabilidade",
    "TI – Gestão de Governança de TI",
    "TI – Segurança da Informação",
    "TI – Ciência e Análise de Dados",
    "TI – Inteligência Artificial",
    "TI – Desenvolvimento de Sistemas",
    "TI – Infraestrutura de TI",
    "TI – Banco de Dados",
  ].map((name) => ({ choiceGroup: "Especialidade", group: SPECIFIC, name })),
  { choiceGroup: null, group: "Prova Discursiva", name: "Prova Discursiva" },
];

function tjpbInput(name: string): SubjectTopicsEvalInput {
  return {
    documents: [TJPB_NOTICE],
    exam: "Concurso do Tribunal de Justiça da Paraíba (TJPB)",
    subject: TJPB_SUBJECTS.findIndex((subject) => subject.name === name),
    subjects: TJPB_SUBJECTS,
  };
}

const ENEM_AREAS = [
  "Linguagens, Códigos e suas Tecnologias",
  "Matemática e suas Tecnologias",
  "Ciências da Natureza e suas Tecnologias",
  "Ciências Humanas e suas Tecnologias",
].map((name) => ({ choiceGroup: null, group: null, name }));

function enemMatrixInput(name: string): SubjectTopicsEvalInput {
  return {
    documents: [
      {
        title: "Matriz de Referência Enem",
        url: "https://download.inep.gov.br/download/enem/matriz_referencia.pdf",
      },
    ],
    exam: "ENEM",
    subject: ENEM_AREAS.findIndex((area) => area.name === name),
    subjects: ENEM_AREAS,
  };
}

/** As the blueprint reading listed them (12 Dec 2026), from the paper's codifier. */
const EGE_PHYSICS_SUBJECTS = [
  "Механика",
  "Молекулярная физика",
  "Электродинамика",
  "Квантовая физика",
].map((name) => ({ choiceGroup: null, group: null, name }));

function egePhysicsInput(name: string): SubjectTopicsEvalInput {
  return {
    documents: [
      {
        title: "Демонстрационный вариант, спецификация и кодификатор КИМ ЕГЭ 2027 года по физике",
        url: "https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/fi_11_2027.zip",
      },
    ],
    exam: "ЕГЭ, Физика",
    subject: EGE_PHYSICS_SUBJECTS.findIndex((subject) => subject.name === name),
    subjects: EGE_PHYSICS_SUBJECTS,
  };
}

const TOLC_S_SUBJECTS = [
  "Matematica di base",
  "Ragionamento, problemi e comprensione del testo",
  "Biologia",
  "Chimica",
  "Fisica",
  "Scienze della Terra",
  "Inglese",
].map((name) => ({ choiceGroup: null, group: null, name }));

/**
 * As production read them (17 Dec 2026): the syllabus PDF draws its formulas and set symbols as
 * pictures its text leaves out, and the syllabus page writes them as text.
 */
function tolcSInput(name: string): SubjectTopicsEvalInput {
  return {
    documents: [
      {
        pin: {
          format: "pdf",
          sha256: "292c9ac1ae828875fb990d307409b7f17912170e137a170a6ae66cb55abb6b32",
        },
        title: "Sillabo delle conoscenze richieste TOLC-S",
        url: "https://www.cisiaonline.it/sites/default/files/Sillabi/2026/Sillabo-TOLC-S-2026.pdf",
      },
      {
        pin: {
          format: "page",
          sha256: "87e32dcff73d3b55e72bd119ba82447200d3c4cd1a2f39ccd21da24da6c52774",
        },
        title: "TOLC-S: struttura della prova e sillabo",
        url: "https://www.cisiaonline.it/tolc/tolc-s/struttura-della-prova-e-sillabo",
      },
    ],
    exam: "TOLC-S",
    subject: TOLC_S_SUBJECTS.findIndex((subject) => subject.name === name),
    subjects: TOLC_S_SUBJECTS,
  };
}

function materialInput({
  exam,
  subject,
  text,
  title,
}: {
  exam: string;
  subject: string;
  text: string;
  title: string;
}): SubjectTopicsEvalInput {
  return {
    documents: [{ text, title }],
    exam,
    subject: 0,
    subjects: [{ choiceGroup: null, group: null, name: subject }],
  };
}

/** From the syllabus of the TJSP's notice nº 02/2026. */
const TJSP_INTERNAL_RULES = `6. Legislação Interna:
6.1. Resolução TJSP nº 850/2021 (Regulamenta o teletrabalho no âmbito do Tribunal de Justiça do Estado de São Paulo e dá outras providências). Disponível em: <https://esaj.tjsp.jus.br/gcn-frontend-vue/legislacao/find/196070>
6.2. Resolução TJSP nº 963/2025 (Dispõe sobre a governança e utilização do sistema eproc nas unidades do Poder Judiciário do Estado de São Paulo e dá outras providências). Disponível em: <https://esaj.tjsp.jus.br/gcn-frontend-vue/legislacao/find/229313>
6.2. Lei Complementar n° 1.111/ 2010 (Institui o Plano de Cargos e Carreiras dos servidores do Tribunal de Justiça do Estado de São Paulo e dá providências correlatas)
6.3. Regimento Interno do Tribunal de Justiça
6.4. Normas da Corregedoria Geral da Justiça: Tomo I – Capítulo II: Seção I – subseções I e II. Disponível em: <https://www.tjsp.jus.br/Corregedoria/Comunicados/NormasJudiciais>`;

/** Two subjects of the annex of the CFC's notice nº 03/2026, whose items are lettered and titled in capitals. */
const CFC_ANNEX = `2. CONTABILIDADE DE CUSTOS
A) CONCEITOS, OBJETIVOS E FINALIDADES DA CONTABILIDADE DE CUSTOS: Conceito de gastos, custos, despesas, investimento e perdas. Princípios e conceitos contábeis aplicados à Contabilidade de Custos.
B) CLASSIFICAÇÃO E NOMENCLATURA DOS CUSTOS: Custos fixos, custos variáveis, custos diretos e indiretos; custos controláveis e não controláveis; Custos primários e custos de transformação.
C) CONTROLE, REGISTRO CONTÁBIL, APURAÇÃO E ALOCAÇÃO DE CUSTOS: Custos dos produtos em elaboração e serviços em andamento, custo dos produtos acabados, equivalentes de produção e custos conjuntos. Apropriação dos custos conjuntos aos coprodutos e subprodutos. Custos com mão de obra direta e indireta. Custos com materiais diretos e indiretos. Custos com matéria-prima, material secundário e material de embalagem. Métodos de controle de estoques de materiais. Custos indiretos de fabricação e seus critérios de rateio. Departamentalização. Centros de custos. Custo dos produtos vendidos e dos serviços prestados.
D) MÉTODOS DE CUSTEAMENTO: Custeio por Absorção, Custeio Variável, Custeio Baseado em Atividades (ABC) e Custeio Pleno (RKW).
E) SISTEMAS DE ACUMULAÇÃO DE CUSTOS: Acumulação de custos por ordem de produção ou encomendas. Acumulação de custos por processo. Custo por produto, custo por processo e custo por atividade.
F) APURAÇÃO DE CUSTOS PARA CONTROLE: Custos reais (históricos), estimados e projetados. Custo Padrão. Componentes do custo padrão (padrões físicos e padrões financeiros).
3. CONTABILIDADE APLICADA AO SETOR PÚBLICO
A) ESTRUTURA CONCEITUAL PARA ELABORAÇÃO E DIVULGAÇÃO DE INFORMAÇÃO CONTÁBIL DE PROPÓSITO GERAL PELAS ENTIDADES DO SETOR PÚBLICO: Função, Autoridade e Alcance da Estrutura Conceitual. Objetivos e Usuários da Informação Contábil de Propósito Geral das Entidades do Setor Público. Características Qualitativas. Entidade que reporta a Informação Contábil. Elementos das Demonstrações Contábeis. Mensuração de Ativos e Passivos nas Demonstrações Contábeis. Apresentação de Informação no Relatório Contábil de Propósito Geral das Entidades do Setor Público.
B) CAIXA E EQUIVALENTES DE CAIXA: conceito de caixa e equivalentes de caixa. moeda estrangeira. aplicações financeiras do custo amortizado. aplicações financeiras vj pelo resultado. aplicações financeirosdo valor justo pelo pl. sitauções especiais: saldos negativos. depósitos restituíveis e valores vinculados. aspectos orçamentários.
C) ESTOQUES: Objetivo, Alcance, Definições, Mensuração de Estoques, Reconhecimento no Resultado, Divulgação. Evidenciação e contabilização dos estoques.`;

/** Each cited by its row in the outline's table of domain weights, as the reading quoted it. */
const CISSP_DOMAINS = [
  { name: "Security and Risk Management", weight: "16%" },
  { name: "Asset Security", weight: "10%" },
  { name: "Security Architecture and Engineering", weight: "13%" },
  { name: "Communication and Network Security", weight: "13%" },
  { name: "Identity and Access Management (IAM)", weight: "13%" },
  { name: "Security Assessment and Testing", weight: "12%" },
  { name: "Security Operations", weight: "13%" },
  { name: "Software Development Security", weight: "10%" },
].map(({ name, weight }, index) => ({
  choiceGroup: null,
  group: null,
  name,
  passages: [
    {
      document: 1,
      passage: `| Domains | Average Weight | … | ${index + 1}. ${name} | ${weight} |`,
    },
  ],
}));

/** As production read them (9 Dec 2026): each numbered objective lists its items as dashes. */
function cisspInput(name: string): SubjectTopicsEvalInput {
  return {
    documents: [
      {
        pin: {
          format: "page",
          sha256: "74fb0aa9528823addfc8c8e2230b380dd5dcde4fae02e9ae4dfafb0fcfc723db",
        },
        title: "CISSP Certification Exam Outline Summary",
        url: "https://www.isc2.org/certifications/cissp/cissp-certification-exam-outline",
      },
      {
        pin: {
          format: "page",
          sha256: "da98c0d952e3ac1abfb2d460c351f5639e646d4bd502e07e27c430e6d7ca3a87",
        },
        title: "Computerized Adaptive Testing",
        url: "https://www.isc2.org/certifications/computerized-adaptive-testing",
      },
    ],
    exam: "CISSP",
    subject: CISSP_DOMAINS.findIndex((domain) => domain.name === name),
    subjects: CISSP_DOMAINS,
  };
}

/** The blueprint reading's subjects for the Banco Central's Auditor, whose candidates take one profile. */
const BCB_SUBJECTS = [
  ...[
    "Língua Portuguesa",
    "Língua Inglesa",
    "Raciocínio Lógico Matemático",
    "Legislação e Ética",
  ].map((name) => ({ choiceGroup: null, group: "Conhecimentos Gerais (Módulo I)", name })),
  ...["Supervisão", "Política Econômica", "Inteligência de Dados", "Segurança Cibernética"].map(
    (name) => ({ choiceGroup: "Perfil", group: "Conhecimentos Específicos (Módulo II)", name }),
  ),
  { choiceGroup: null, group: "Prova Discursiva", name: "Prova Discursiva" },
];

export const TEST_CASES: TopicsCase[] = [
  {
    expected: {
      absent: ["estruturas logicas", "conjuntos numericos"],
      minTopics: 15,
      present: ["dominio da ortografia oficial", "emprego de elementos de referenciacao"],
    },
    id: "pt-tjpb-lingua-portuguesa",
    language: "pt",
    origin: "production",
    userInput: tjpbInput("Língua Portuguesa"),
  },
  {
    expected: {
      // The last one is an item run together with its first sub-item, which is a topic of its own.
      absent: [
        "juros simples",
        "governanca e estrutura das sociedades",
        "garantias fundamentais: 3.1",
      ],
      headings: ["direito constitucional", "direito penal"],
      minTopics: 260,
      present: [
        "principios fundamentais",
        "codigo de processo civil",
        "teoria geral dos direitos humanos",
      ],
    },
    id: "pt-tjpb-judiciaria-specialty",
    language: "pt",
    origin: "production",
    userInput: tjpbInput("Judiciária"),
  },
  {
    expected: {
      absent: [
        "metodologias de elaboracao, revisao, acompanhamento e desdobramento",
        "taxa de congestionamento",
      ],
      minTopics: 30,
      present: ["padroes de projeto gof", "aplicacoes moveis", "arquitetura de computadores"],
    },
    id: "pt-tjpb-ti-desenvolvimento-specialty",
    language: "pt",
    origin: "production",
    userInput: tjpbInput("TI – Desenvolvimento de Sistemas"),
  },
  {
    expected: {
      // A content's description lists items under its name, which is the topic itself.
      absent: ["desigualdades", "fatoracao"],
      minTopics: 5,
      present: ["conhecimentos numericos", "conhecimentos geometricos", "conhecimentos algebricos"],
    },
    id: "pt-enem-matriz-matematica",
    language: "pt",
    origin: "production",
    userInput: enemMatrixInput("Matemática e suas Tecnologias"),
  },
  {
    expected: {
      absent: ["cultura material e imaterial", "revolucoes sociais e politicas"],
      minTopics: 4,
      present: ["diversidade cultural, conflitos e vida em sociedade"],
    },
    id: "pt-enem-matriz-humanas",
    language: "pt",
    origin: "production",
    userInput: enemMatrixInput("Ciências Humanas e suas Tecnologias"),
  },
  {
    expected: {
      // The codifier's formulas come out of the PDF as scattered letters, numbers and a symbol
      // font's private glyphs. The scorer reads й as и.
      absent: ["q q q q", "отн отн", "абс c n", " ... , ...", "\uF075", "= li"],
      // Its 50 numbered items, each copied up to its first sentence.
      maxTopics: 50,
      minTopics: 40,
      present: [
        "взаимодеиствие зарядов",
        "закон ома для участка цепи",
        "правило ленца",
        "дисперсия света",
      ],
    },
    id: "ru-ege-physics-codifier-formulas",
    language: "ru",
    origin: "production",
    userInput: egePhysicsInput("Электродинамика"),
  },
  {
    expected: {
      // The PDF's copy of these items, with holes where its formulas were drawn.
      absent: ["del tipo , funzioni", "del tipo con e costanti", "ad esempio del tipo ,"],
      minTopics: 25,
      present: ["1/(ax+b) con a e b costanti", "f(x) = g(x)", "teorema di pitagora"],
    },
    id: "it-tolc-s-formulas-drawn-in-pdf",
    language: "it",
    origin: "production",
    userInput: tolcSInput("Matematica di base"),
  },
  {
    expected: {
      absent: ["i simboli , ,", "scritture come per indicare", "dato un punto , ricavare"],
      minTopics: 15,
      present: ["∩, ∪", "f(a) = b", "h(g(x))"],
    },
    id: "it-tolc-s-symbols-drawn-in-pdf",
    language: "it",
    origin: "production",
    userInput: tolcSInput("Ragionamento, problemi e comprensione del testo"),
  },
  {
    expected: {
      absent: ["hemacia", "antibiotico"],
      minTopics: 5,
      present: ["teoria celular", "membrana plasmatica", "organelas", "virus"],
    },
    id: "pt-class-notes-biologia-celular",
    language: "pt",
    userInput: materialInput({
      exam: "Prova de biologia (1º ano), a célula",
      subject: "A célula",
      text: 'BIOLOGIA - 1º ANO B - Prof.ª Juliana\nResumo pra prova de sexta (9/10): A CÉLULA\n\n1) Teoria celular\n- Todo ser vivo é formado por células (exceto vírus!)\n- A célula é a menor unidade da vida\n- Toda célula vem de outra célula (Virchow)\n- Hooke viu as "celas" na cortiça (1665)\n\n2) Procarionte x eucarionte\n- Procarionte: sem núcleo (DNA solto no citoplasma = nucleoide), sem organelas membranosas. Ex: bactérias\n- Eucarionte: núcleo com carioteca + organelas. Ex: animais, plantas, fungos, protozoários\n- As duas têm: membrana plasmática, citoplasma, ribossomos, DNA\n\n3) Membrana plasmática\n- Bicamada de fosfolipídios + proteínas (mosaico fluido)\n- Permeabilidade seletiva\n- Transporte passivo (sem gasto de ATP): difusão simples, difusão facilitada, osmose\n- Osmose: água vai do meio hipotônico (menos concentrado) para o hipertônico (mais concentrado)\n- Hemácia em água pura incha e estoura (hemólise); em solução muito salgada murcha\n- Transporte ativo: gasta ATP, contra o gradiente. Ex: bomba de sódio e potássio\n- Endocitose (fagocitose e pinocitose) e exocitose\n\n4) Organelas (CAI MUITO!!)\n- Mitocôndria: respiração celular, produz ATP\n- Cloroplasto: fotossíntese (só em plantas e algas)\n- Ribossomos: síntese de proteínas\n- RE rugoso: tem ribossomos, faz proteínas / RE liso: lipídios, desintoxicação\n- Complexo golgiense: modifica, empacota e secreta\n- Lisossomo: digestão intracelular\n- Vacúolo: grande na célula vegetal\n- Parede celular: célula vegetal (celulose)\n\n5) Núcleo\n- Carioteca (envoltório nuclear com poros)\n- Cromatina = DNA + proteínas\n- Nucléolo: produz ribossomos\n\n6) Vírus\n- Acelulares, só se reproduzem dentro de células (parasitas intracelulares obrigatórios)\n- Capsídeo de proteína + material genético (DNA ou RNA)\n- Antibiótico NÃO funciona contra vírus\n\nA prof disse: vai ter questão de completar a tabela das organelas e uma dissertativa sobre osmose!',
      title: "Resumo pra prova de biologia",
    }),
  },
  {
    expected: {
      absent: ["fluid mosaic", "sodium-potassium"],
      minTopics: 4,
      present: ["cell size", "membrane structure", "membrane transport", "compartmentalization"],
    },
    id: "en-class-notes-ap-biology-unit-2",
    language: "en",
    userInput: materialInput({
      exam: "AP Biology unit 2 test",
      subject: "Unit 2",
      text: "AP Biology - Mr. Daniels - Unit 2 review (test on Thursday)\n\n1. Cell size and surface area-to-volume ratio\n- Smaller cells exchange materials faster: higher SA:V\n- Calculate SA:V for a cube (side 1 cm vs 3 cm)\n\n2. Membrane structure\n- Phospholipid bilayer, fluid mosaic model\n- Cholesterol keeps the membrane fluid at low temperatures\n\n3. Membrane transport\n- Passive: simple diffusion, facilitated diffusion, osmosis\n- Tonicity: hypotonic, isotonic, hypertonic solutions\n- Active transport uses ATP (sodium-potassium pump)\n\n4. Compartmentalization\n- Endomembrane system: ER, Golgi, lysosomes\n- Endosymbiotic theory (mitochondria and chloroplasts)\n\nTest format: 20 multiple choice questions (four choices each) plus one free-response essay where you design an experiment on osmosis in potato cores. Calculators allowed.",
      title: "Unit 2 review",
    }),
  },
  {
    expected: {
      absent: ["battery", "electricity - circuits"],
      minTopics: 4,
      present: ["current", "ohm's law", "power", "series circuit"],
    },
    id: "en-photo-notes-under-one-title",
    language: "en",
    userInput: materialInput({
      exam: "Physics test on circuits",
      subject: "Electricity",
      text: String.raw`# Electricity - circuits

Current: $I = Q / t$ (unit: ampere)

Ohm's law: $V = I \cdot R$

Ex.: $R = 6\,\Omega$, $I = 2$ A → $V = 12$ V

Power: $P = V \cdot I$

Series circuit: same current through every resistor, $R_{total} = R_1 + R_2$

Q3: a 9 V battery drives 0.5 A. What is the resistance?`,
      title: "Photo of physics notes",
    }),
  },
  {
    expected: {
      absent: [],
      minTopics: 19,
      present: [
        "riconoscere e applicare comuni schemi di ragionamento",
        "si conclude che q e vero",
        "si conclude che da non q segue non p",
        "comprendere scritture come",
        "dato il grafico di una funzione",
      ],
    },
    id: "it-tolc-s-unmarked-sub-items",
    language: "it",
    origin: "production",
    // The PDF alone, where an item's sub-items are bare lines under it, without a number or a dash.
    userInput: {
      ...tolcSInput("Ragionamento, problemi e comprensione del testo"),
      documents: tolcSInput("Ragionamento, problemi e comprensione del testo").documents.slice(
        0,
        1,
      ),
    },
  },
  {
    expected: {
      absent: ["data classification", "secure coding guidelines and standards"],
      minTopics: 46,
      present: [
        "1.1 - understand, adhere to, and promote professional ethics",
        "isc2 code of professional ethics",
        "due care/due diligence",
        "cybercrimes and data breaches",
        "1.12 - establish and maintain a security awareness",
        "program effectiveness evaluation",
      ],
    },
    id: "en-cissp-dash-items",
    language: "en",
    origin: "production",
    userInput: cisspInput("Security and Risk Management"),
  },
  {
    expected: {
      absent: ["isc2 code of professional ethics", "data classification"],
      minTopics: 30,
      present: [
        "8.1 - understand and integrate security in the software development life cycle",
        "development methodologies",
        "maturity models",
        "8.5 - define and apply secure coding guidelines and standards",
        "software-defined security",
      ],
    },
    id: "en-cissp-dash-items-last-domain",
    language: "en",
    origin: "production",
    userInput: cisspInput("Software Development Security"),
  },
  {
    // Each block was stored whole, letter and capitals included: paragraphs nobody could tick off.
    expected: {
      absent: ["ativo biologico", "metodos de custeamento", "a) conceitos"],
      headings: [
        "conceitos, objetivos e finalidades da contabilidade de custos",
        "metodos de custeamento",
        "apuracao de custos para controle",
      ],
      minTopics: 20,
      present: [
        "departamentalizacao",
        "centros de custos",
        "custos com mao de obra direta e indireta",
        "acumulacao de custos por processo",
        "custo padrao",
      ],
    },
    id: "pt-cfc-lettered-blocks",
    language: "pt",
    origin: "production",
    userInput: {
      documents: [{ text: CFC_ANNEX, title: "Edital nº 03/2026 – Exame de Suficiência" }],
      exam: "Exame de Suficiência do CFC",
      subject: 0,
      subjects: [
        { choiceGroup: null, group: null, name: "Contabilidade de Custos" },
        { choiceGroup: null, group: null, name: "Contabilidade Aplicada ao Setor Público" },
      ],
    },
  },
  {
    // Each item also said where to read it online, and that address became part of the topic.
    expected: {
      absent: ["http", "disponivel em"],
      maxTopics: 5,
      minTopics: 5,
      present: ["resolucao tjsp nº 850/2021", "resolucao tjsp nº 963/2025", "regimento interno"],
    },
    id: "pt-tjsp-items-with-addresses",
    language: "pt",
    origin: "production",
    userInput: {
      documents: [{ text: TJSP_INTERNAL_RULES, title: "Edital nº 02/2026 – Concurso do TJSP" }],
      exam: "Concurso TJSP, Escrevente Técnico Judiciário",
      subject: 0,
      subjects: [
        { choiceGroup: null, group: "Conhecimentos em Direito", name: "Legislação Interna" },
      ],
    },
  },
  {
    // Item 10.2's table counts these eight disciplines, so each is a heading over the sentences its
    // numbered paragraph lists: read as items, they left the profile eight topics.
    expected: {
      absent: [
        "fundamentos, arquitetura, modelagem",
        "gestao de ameacas",
        "microeconomia",
        // Two sentences the notice runs together without a space.
        "projetos.testes",
      ],
      headings: BCB_2026_DATA_DISCIPLINES.map((name) => normalizeString(name)),
      minTopics: 50,
      present: [
        "metadados tecnicos, operacionais e de negocio",
        "modelagem dimensional",
        "controle de versao com git",
        "processamento distribuido e big data",
        "analise de sobrevivencia",
        "governanca de modelos analiticos e de ia",
      ],
    },
    id: "pt-bcb-2026-numbered-disciplines",
    language: "pt",
    origin: "production",
    userInput: {
      documents: BCB_2026_AUDITOR_DOCUMENTS,
      exam: "Concurso do Banco Central do Brasil, Auditor",
      subject: BCB_SUBJECTS.findIndex((subject) => subject.name === "Inteligência de Dados"),
      subjects: BCB_SUBJECTS,
    },
  },
  {
    // The law discipline lists its items under three titles, each numbering from 1 again, and some
    // items run on for 25 sentences: they were copied whole, cut to the first or given the title.
    expected: {
      absent: [
        "macroeconomia",
        "^administrativo$",
        "administrativo: 1",
        "comercial e empresarial",
        "^penal$",
        "penal: 1",
        "constituicao. objeto",
        "conceito. regime juridico",
        "conceito, principios. caracteristicas",
        "crime. conceito",
      ],
      headings: [
        "contabilidade de instituicoes financeiras",
        "supervisao do sistema financeiro nacional",
        "direito administrativo, comercial, empresarial e penal",
        "financas",
      ],
      minTopics: 185,
      present: [
        "6. titulos de credito",
        "agente escriturador",
        "cedula de credito bancario",
        "coacao irresistivel",
        "crimes falimentares",
        // One sentence, however many parts its semicolons give it.
        "instrumentos financeiros: titulos publicos federais; titulos de divida",
      ],
    },
    id: "pt-bcb-2026-disciplines-with-sub-headings",
    language: "pt",
    origin: "production",
    userInput: {
      documents: BCB_2026_AUDITOR_DOCUMENTS,
      exam: "Concurso do Banco Central do Brasil, Auditor",
      subject: BCB_SUBJECTS.findIndex((subject) => subject.name === "Supervisão"),
      subjects: BCB_SUBJECTS,
    },
  },
];
