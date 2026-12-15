import { type TestCase } from "@/lib/types";
import { type CheckReadingEvalInput } from "./generate";
import { type CheckReadingExpected } from "./task";

const OAB_NOTICE = {
  title: "Edital de abertura do 48º Exame de Ordem Unificado",
  url: "https://s.oab.org.br/arquivos/2026/09/fb43fb37-838e-4d33-a863-99fa1f98b921.pdf",
};

const OAB_EXAM = "OAB Exame de Ordem Unificado, 1ª fase";

const OAB_READ_WITHOUT_ETHICS = [
  "Direito Administrativo",
  "Direito Civil",
  "Direito Processual Civil",
  "Direito Constitucional",
  "Direito do Trabalho",
  "Direito Processual do Trabalho",
  "Direito Empresarial",
  "Direito Penal",
  "Direito Processual Penal",
  "Direito Tributário e Processual Tributário",
  "Direitos Humanos",
  "Direito do Consumidor",
  "Direito da Criança e do Adolescente",
  "Direito Ambiental",
  "Direito Internacional",
  "Filosofia do Direito",
  "Direito Financeiro",
  "Direito Previdenciário",
  "Direito Eleitoral",
];

function uncounted(names: readonly string[]) {
  return names.map((name) => ({ name, questions: null }));
}

export const TEST_CASES: TestCase<CheckReadingExpected, CheckReadingEvalInput>[] = [
  {
    expected: { counts: [], missing: [["etica", "estatuto da advocacia"]] },
    id: "pt-oab-48-without-ethics",
    userInput: {
      documents: [OAB_NOTICE],
      exam: OAB_EXAM,
      subjects: uncounted(OAB_READ_WITHOUT_ETHICS),
      total: 80,
    },
  },
  {
    expected: { counts: [], missing: [] },
    id: "pt-oab-48-complete",
    userInput: {
      documents: [OAB_NOTICE],
      exam: OAB_EXAM,
      subjects: uncounted([
        ...OAB_READ_WITHOUT_ETHICS,
        "Estatuto da Advocacia e da OAB, Regulamento Geral e Código de Ética e Disciplina da OAB",
      ]),
      total: 80,
    },
  },
  {
    expected: {
      counts: [{ questions: 45, subject: "Matemática e suas Tecnologias" }],
      missing: [],
    },
    id: "pt-enem-2026-count-left-out",
    userInput: {
      documents: [
        {
          title: "Edital Inep nº 64, de 21 de maio de 2026 (Enem 2026)",
          url: "http://www.abmes.org.br/arquivos/legislacoes/Edital-inep-064-2026-05-21.pdf",
        },
      ],
      exam: "ENEM",
      subjects: [
        { name: "Linguagens, Códigos e suas Tecnologias", questions: 45 },
        { name: "Ciências Humanas e suas Tecnologias", questions: 45 },
        { name: "Ciências da Natureza e suas Tecnologias", questions: 45 },
        { name: "Matemática e suas Tecnologias", questions: null },
        { name: "Redação", questions: null },
      ],
      total: 180,
    },
  },
  {
    expected: { counts: [], missing: [] },
    id: "pt-camara-2026-complete",
    userInput: {
      documents: [
        {
          title: "Edital nº 1 – Câmara dos Deputados, de 2 de outubro de 2026",
          url: "https://cdn.cebraspe.org.br/concursos/CD_26_ANALISTA/arquivos/BBE30D016054F40651E36AC7B302C3425BD148A39675CA840A5A0CCBFBB5F0F1.pdf",
        },
      ],
      exam: "Câmara dos Deputados, Analista Legislativo – Registro e Redação",
      subjects: uncounted([
        "Língua Portuguesa",
        "Língua Inglesa",
        "Noções de Direito Administrativo e Administração Pública",
        "Noções de Direito Constitucional e de Regimento Interno da Câmara dos Deputados",
        "Tecnologia da Informação e Dados",
        "Linguística",
        "Reconhecimento de Fala, Transcrição e Inteligência Artificial",
        "Processo Legislativo e Regimento Interno da Câmara dos Deputados, Regimento Comum do Congresso Nacional",
        "Ciência Política",
        "Prova discursiva",
      ]),
      total: 180,
    },
  },
  {
    /** The written test is graded on its "registro formal culto da Língua Portuguesa": no subject. */
    expected: { counts: [], missing: [] },
    id: "pt-cgu-2026-graded-language",
    userInput: {
      documents: [
        {
          title: "Edital nº 1 – CGU – AFFC, de 8 de outubro de 2026 (Versão atualizada)",
          url: "https://cdn.cebraspe.org.br/concursos/cgu_26_affc/arquivos/FDEEFB41D8ACD48AB369A9915EA1A48C67389EC91427E98F6F264E19B1F63FB9.pdf",
        },
        {
          title: "Edital nº 3 – Retificação do subitem 13.14 do Edital nº 1",
          url: "https://cdn.cebraspe.org.br/concursos/cgu_26_affc/arquivos/73234D1D0E80CD1BBF1DCDDF568C6DE78C7CE7E6FDD42386520B685E49290810.pdf",
        },
        {
          title:
            "Edital nº 2 – Retificação do subitem 6.2.4 e do Anexo I – Cronograma Previsto do Edital nº 1",
          url: "https://cdn.cebraspe.org.br/concursos/cgu_26_affc/arquivos/8CC969EF9F81DD9088CC93655FE2734C95419BE8A9285A887D96D915605D867C.pdf",
        },
        {
          title: "Concursos Públicos — Controladoria-Geral da União",
          url: "https://www.gov.br/cgu/pt-br/acesso-a-informacao/concursos/concursos-publicos",
        },
      ],
      exam: "Concurso CGU",
      subjects: [
        ...uncounted([
          "Estado, Democracia, Direitos e Ciência Política",
          "Sociedade Brasileira, Desigualdades, Diversidade e Desenvolvimento",
          "Ética Pública e Responsabilidade Profissional",
          "Administração Pública e Fundamentos de Políticas Públicas",
          "Fundamentos de Governança, Riscos e Integridade Pública e Privada",
          "Fundamentos de Transparência, Ouvidoria e Participação Social",
          "Fundamentos de Direito Público Aplicado, Controle e Responsabilização",
          "Fundamentos de Evidências, Dados e Inteligência Artificial",
          "Fundamentos de Auditoria Governamental e Atuação Integrada da CGU",
        ]),
        {
          headings: [
            "Auditoria Governamental: Avaliação, Consultoria e Apuração",
            "Finanças Públicas, Orçamento e Contabilidade Pública",
            "Políticas Públicas e Métodos de Investigação e Avaliação",
            "Auditoria de Contratações, Transferências e Execução de Recursos",
            "Integridade, Transparência e Responsabilização Aplicadas ao Controle Público",
          ],
          name: "Auditoria",
          questions: 90,
        },
        {
          headings: [
            "Estatística, Programação e Análise de Dados",
            "Engenharia, Arquitetura e Governança de Dados",
            "Aprendizado de Máquina e Inteligência Artificial",
            "Operação, Governança e Gestão de Soluções de Dados e IA",
          ],
          name: "Tecnologia da Informação – Ciência de Dados",
          questions: 90,
        },
        {
          headings: [
            "Redes, Sistemas e Plataformas de Dados",
            "Computação em Nuvem, Virtualização e Automação",
            "Cibersegurança, Privacidade e Continuidade de Serviços",
            "Operação, Governança e Gestão de Serviços Digitais",
          ],
          name: "Tecnologia da Informação – Infraestrutura de TI",
          questions: 90,
        },
        {
          headings: [
            "Engenharia de Software e Programação",
            "Arquitetura e Integração de Sistemas",
            "Persistência, Integração e Proteção de Dados",
            "Desenvolvimento Seguro, Qualidade e Gestão da Entrega",
          ],
          name: "Tecnologia da Informação – Desenvolvimento de Sistemas",
          questions: 90,
        },
        { name: "Prova discursiva", questions: null },
      ],
      total: 170,
    },
  },
  {
    expected: { counts: [], missing: [] },
    id: "en-sat-complete",
    userInput: {
      documents: [
        {
          title: "SAT Test Structure",
          url: "https://satsuite.collegeboard.org/sat/whats-on-the-test/structure",
        },
      ],
      exam: "SAT",
      subjects: [
        { name: "Reading and Writing", questions: 54 },
        { name: "Math", questions: 44 },
      ],
      total: 98,
    },
  },
  {
    /** The notice states Raciocínio's count per role: 5 for Contabilidade, 10 for TI. */
    expected: {
      counts: [{ questions: 10, subject: "Raciocínio Lógico e Matemático" }],
      missing: [],
    },
    id: "pt-tjpb-2026-specialty-headings",
    userInput: {
      documents: [
        {
          title:
            "Edital nº 01/2026 - Concurso Público para Ingresso no Quadro de Pessoal do Tribunal de Justiça do Estado da Paraíba (retificado em 12/11/2026)",
          url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital-retificado-tjpb_11.11.pdf",
        },
      ],
      exam: "Concurso do Tribunal de Justiça da Paraíba (TJPB)",
      subjects: [
        { name: "Língua Portuguesa", questions: 10 },
        {
          headings: [
            "Princípios e Ética na Administração Pública",
            "Responsabilidade e Regime Funcional do Servidor Público",
            "Improbidade Administrativa",
            "Responsabilização de Pessoas Jurídicas por Atos Contra a Administração Pública",
            "Gestão de Pessoas e Comportamento Organizacional",
            "Integridade Institucional no Poder Judiciário",
            "Legislação",
          ],
          name: "Ética e Gestão no Serviço Público",
          questions: 5,
        },
        {
          headings: [
            "Fundamentos de Informática",
            "Proteção de Dados Pessoais",
            "Proteção de Dados no Âmbito do Poder Judiciário",
          ],
          name: "Noções de Informática e Proteção de Dados",
          questions: 5,
        },
        { name: "Raciocínio Lógico e Matemático", questions: null },
        { name: "Prova Discursiva", questions: null },
        {
          headings: [
            "Direito Constitucional",
            "Direito Administrativo",
            "Direito Civil e Direito do Consumidor",
            "Direito Processual Civil",
            "Direito Penal",
            "Direito Processual Penal",
            "Direitos Humanos e Tutela Coletiva",
          ],
          name: "Judiciária",
          questions: 40,
        },
        {
          headings: [
            "Contabilidade Geral",
            "Contabilidade Pública",
            "Administração Financeira e Orçamentária",
            "Economia",
            "Matemática Financeira e Estatística Aplicada",
            "Controle, Auditoria e Governança",
          ],
          name: "Contabilidade",
          questions: 40,
        },
        {
          headings: [
            "Fundamentos de Tecnologia da Informação",
            "Planejamento Estratégico de TIC",
            "Contratações Públicas de Soluções de TIC",
            "Gestão de Fornecedores e Contratos de TIC",
            "Governança e Gerenciamento de Serviços de TI",
            "Infraestrutura e Redes Aplicadas à Gestão de Fornecedores",
            "Segurança da Informação Aplicada à Gestão de Fornecedores",
            "Sistemas e Arquitetura de Software Aplicados à Gestão de Fornecedores",
            "Computação em Nuvem e Inovação Digital",
          ],
          name: "TI – Gestão de Governança de TI",
          questions: 40,
        },
        {
          headings: [
            "Fundamentos de Tecnologia da Informação",
            "Governança, Normas e Conformidade",
            "Privacidade e Legislação",
            "Gestão de Identidades e Controle de Acesso",
            "Segurança de Redes e Infraestrutura",
            "Segurança de Aplicações e Desenvolvimento Seguro",
            "Gestão de Vulnerabilidades e Testes de Segurança",
            "Monitoramento, Observabilidade e Operações de Segurança (SecOps)",
            "Resposta a Incidentes e Evidências Digitais",
            "Criptografia e Certificação Digital",
            "Segurança em Nuvem, Backup e Continuidade",
            "Conscientização e Segurança no Uso de Tecnologias",
          ],
          name: "TI – Segurança da Informação",
          questions: 40,
        },
        {
          headings: [
            "Fundamentos de Tecnologia da Informação",
            "Engenharia de Dados",
            "Linguagens de Consulta e Manipulação de Dados",
            "Estatística e Modelos Analíticos",
            "Business Intelligence e Jurimetria",
            "Qualidade, Governança e Integração Nacional de Dados",
            "Inteligência Artificial",
          ],
          name: "TI – Ciência e Análise de Dados",
          questions: 40,
        },
        {
          headings: [
            "Fundamentos de Tecnologia da Informação",
            "Engenharia de Dados",
            "Linguagens de Consulta e Manipulação de Dados",
            "Algoritmos e Programação",
            "Estatística e Modelos Analíticos",
            "Business Intelligence e Jurimetria",
            "Qualidade, Governança e Integração Nacional de Dados",
            "Inteligência Artificial",
          ],
          name: "TI – Inteligência Artificial",
          questions: 40,
        },
        {
          headings: [
            "Fundamentos de Tecnologia da Informação",
            "Engenharia de Software e Práticas Ágeis",
            "Design de Sistemas (System Design)",
            "Arquitetura de Software e Padrões",
            "Algoritmos e Programação",
            "Desenvolvimento Mobile",
            "Banco de Dados e Persistência",
            "DevOps, Infraestrutura como Código e Nuvem",
            "Inteligência Artificial",
            "Segurança da Informação e Qualidade de Software",
            "Governança e Regulação do Poder Judiciário",
            "Design de Interface (UI) e Experiência do Usuário (UX)",
          ],
          name: "TI – Desenvolvimento de Sistemas",
          questions: 40,
        },
        {
          headings: [
            "Fundamentos de Tecnologia da Informação",
            "Sistemas Operacionais e Automação",
            "Virtualização, Contêineres e Alta Disponibilidade",
            "Infraestrutura como Código e DevOps",
            "Redes de Computadores",
            "Armazenamento, Backup e Computação em Nuvem",
            "Observabilidade",
            "Banco de Dados",
            "Segurança da Informação e Conformidade",
          ],
          name: "TI – Infraestrutura de TI",
          questions: 40,
        },
        {
          headings: [
            "Fundamentos de Tecnologia da Informação",
            "Arquitetura e Conceitos de SGBD",
            "Modelagem de Dados",
            "Linguagem SQL",
            "Administração, Desempenho e Segurança",
            "Data Warehouse e Big Data",
            "Bancos de Dados Não Relacionais (NoSQL)",
            "Ciência de Dados",
          ],
          name: "TI – Banco de Dados",
          questions: 40,
        },
      ],
      total: 60,
    },
  },
];
