import { type TestCase } from "@/lib/types";
import { type SkillLessonOrderParams } from "@zoonk/ai/tasks/curriculum/skill-lesson-order";
import { type SkillLessonOrderExpected } from "./scorer";

type SkillLessonOrderTestCase = TestCase<SkillLessonOrderExpected, SkillLessonOrderParams>;

/** Shared skills whose courses hold more lessons than plans ask, from the weekly plan review (27 Dec 2026). */
export const TEST_CASES: SkillLessonOrderTestCase[] = [
  /** An entrance exam's five English questions test reading, and the skill's first lessons were the verb tenses and an auditor's reports. */
  {
    expectations:
      "An entrance exam's five English questions test reading, and the skill's first lessons were the verb tenses and an auditor's reports.",
    expected: {
      avoids: [
        "Presente simples e presente contínuo",
        "Passado simples e passado contínuo",
        "Present perfect simples e contínuo",
        "Formas de futuro",
        "Condicionais hipotéticas",
        "Discurso indireto",
        "Gerúndio e infinitivo",
        "Quantificadores",
        "Relatórios de auditoria",
        "Conformidade e responsabilização",
        "Riscos e controles",
      ],
      needs: [
        "Ideia central e detalhes",
        "Localização de informações",
        "Inferência textual",
        "Vocabulário pelo contexto",
        ["Tom e intenção do autor", "Tese e razões"],
        ["Conectores de causa e consequência", "Contraste e concessão", "Referência pronominal"],
      ],
      size: 18,
    },
    id: "pt-read-english",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Interpretar hábitos, estados e situações temporárias em textos em inglês",
              id: "Presente simples e presente contínuo",
              title: "Presente simples e presente contínuo",
            },
            {
              canDo: "Distinguir ações concluídas e em andamento em relatos passados",
              id: "Passado simples e passado contínuo",
              title: "Passado simples e passado contínuo",
            },
            {
              canDo: "Interpretar experiências e acontecimentos passados ligados ao presente",
              id: "Present perfect e experiências",
              title: "Present perfect e experiências",
            },
            {
              canDo: "Distinguir duração e resultado de ações",
              id: "Present perfect simples e contínuo",
              title: "Present perfect simples e contínuo",
            },
            {
              canDo: "Ordenar acontecimentos anteriores a um marco passado",
              id: "Past perfect e sequência de eventos",
              title: "Past perfect e sequência de eventos",
            },
            {
              canDo: "Interpretar expressões de duração e prazo",
              id: "Marcadores temporais",
              title: "Marcadores temporais",
            },
          ],
          title: "Tempo e aspecto em inglês",
        },
        {
          lessons: [
            {
              canDo: "Distinguir planos, previsões e decisões futuras",
              id: "Formas de futuro",
              title: "Formas de futuro",
            },
            {
              canDo: "Interpretar condições reais e consequências possíveis",
              id: "Condicionais reais",
              title: "Condicionais reais",
            },
            {
              canDo: "Distinguir hipóteses presentes de hipóteses passadas",
              id: "Condicionais hipotéticas",
              title: "Condicionais hipotéticas",
            },
            {
              canDo: "Distinguir obrigação, proibição e ausência de obrigação",
              id: "Modais de obrigação e proibição",
              title: "Modais de obrigação e proibição",
            },
            {
              canDo: "Avaliar graus de possibilidade em enunciados",
              id: "Modais de possibilidade e dedução",
              title: "Modais de possibilidade e dedução",
            },
            {
              canDo: "Interpretar conselhos e avaliações sobre o passado",
              id: "Should e avaliação de ações",
              title: "Should e avaliação de ações",
            },
          ],
          title: "Futuro, condições e modalidade",
        },
        {
          lessons: [
            {
              canDo: "Identificar o foco e o agente de uma ação",
              id: "Voz passiva",
              title: "Voz passiva",
            },
            {
              canDo: "Distinguir informação essencial de informação adicional",
              id: "Orações relativas",
              title: "Orações relativas",
            },
            {
              canDo: "Reconhecer quem afirmou uma informação",
              id: "Discurso indireto",
              title: "Discurso indireto",
            },
            {
              canDo: "Interpretar ações após verbos e preposições",
              id: "Gerúndio e infinitivo",
              title: "Gerúndio e infinitivo",
            },
            {
              canDo: "Identificar relações em grupos nominais longos",
              id: "Grupos nominais",
              title: "Grupos nominais",
            },
            {
              canDo: "Distinguir quantidade total, parcial e inexistente",
              id: "Quantificadores",
              title: "Quantificadores",
            },
          ],
          title: "Estruturas de frases e grupos nominais",
        },
        {
          lessons: [
            {
              canDo: "Inferir o sentido de uma palavra pelo contexto",
              id: "Vocabulário pelo contexto",
              title: "Vocabulário pelo contexto",
            },
            {
              canDo: "Reconhecer sentidos de prefixos e sufixos",
              id: "Formação de palavras",
              title: "Formação de palavras",
            },
            {
              canDo: "Distinguir cognatos de falsos cognatos",
              id: "Cognatos e falsos cognatos",
              title: "Cognatos e falsos cognatos",
            },
            {
              canDo: "Interpretar combinações frequentes de palavras",
              id: "Colocações",
              title: "Colocações",
            },
            {
              canDo: "Interpretar verbos frasais pelo contexto",
              id: "Phrasal verbs",
              title: "Phrasal verbs",
            },
            {
              canDo: "Escolher o sentido adequado de uma palavra polissêmica",
              id: "Polissemia em textos profissionais",
              title: "Polissemia em textos profissionais",
            },
          ],
          title: "Vocabulário em contexto",
        },
        {
          lessons: [
            {
              canDo: "Identificar a que pronome uma frase se refere",
              id: "Referência pronominal",
              title: "Referência pronominal",
            },
            {
              canDo: "Reconhecer ideias retomadas sem repetição literal",
              id: "Substituição e elipse",
              title: "Substituição e elipse",
            },
            {
              canDo: "Distinguir causa, consequência e finalidade",
              id: "Conectores de causa e consequência",
              title: "Conectores de causa e consequência",
            },
            {
              canDo: "Distinguir contraste de concessão",
              id: "Contraste e concessão",
              title: "Contraste e concessão",
            },
            {
              canDo: "Identificar a função de um parágrafo na organização do texto",
              id: "Organização de parágrafos",
              title: "Organização de parágrafos",
            },
            {
              canDo: "Distinguir informação central de detalhes de apoio",
              id: "Ideia central e detalhes",
              title: "Ideia central e detalhes",
            },
          ],
          title: "Coesão e organização textual",
        },
        {
          lessons: [
            {
              canDo: "Localizar informações explícitas preservando o contexto",
              id: "Localização de informações",
              title: "Localização de informações",
            },
            {
              canDo: "Distinguir uma inferência sustentada de uma suposição",
              id: "Inferência textual",
              title: "Inferência textual",
            },
            {
              canDo: "Identificar o alcance de uma negação",
              id: "Negação e escopo",
              title: "Negação e escopo",
            },
            {
              canDo: "Distinguir ressalvas de afirmações categóricas",
              id: "Ressalvas e grau de certeza",
              title: "Ressalvas e grau de certeza",
            },
            {
              canDo: "Reconhecer atitude e intenção do autor",
              id: "Tom e intenção do autor",
              title: "Tom e intenção do autor",
            },
          ],
          title: "Informações explícitas e inferências",
        },
        {
          lessons: [
            {
              canDo: "Identificar uma tese e suas razões",
              id: "Tese e razões",
              title: "Tese e razões",
            },
            {
              canDo: "Distinguir evidência de conclusão",
              id: "Evidências e conclusões",
              title: "Evidências e conclusões",
            },
            {
              canDo: "Identificar uma posição contrária e sua resposta",
              id: "Objeção e resposta",
              title: "Objeção e resposta",
            },
            {
              canDo: "Distinguir a voz do autor de outras fontes",
              id: "Atribuição de afirmações",
              title: "Atribuição de afirmações",
            },
            {
              canDo: "Distinguir associação de causa afirmada",
              id: "Associação e causalidade",
              title: "Associação e causalidade",
            },
          ],
          title: "Argumentos e evidências em textos",
        },
        {
          lessons: [
            {
              canDo: "Interpretar achados e recomendações de auditoria",
              id: "Relatórios de auditoria",
              title: "Relatórios de auditoria",
            },
            {
              canDo: "Distinguir conformidade de responsabilização",
              id: "Conformidade e responsabilização",
              title: "Conformidade e responsabilização",
            },
            {
              canDo: "Interpretar riscos e controles descritos em inglês",
              id: "Riscos e controles",
              title: "Riscos e controles",
            },
            {
              canDo: "Distinguir objetivos, resultados e efeitos de políticas",
              id: "Resultados de políticas públicas",
              title: "Resultados de políticas públicas",
            },
            {
              canDo: "Interpretar obrigações em textos institucionais",
              id: "Normas e orientações institucionais",
              title: "Normas e orientações institucionais",
            },
            {
              canDo: "Distinguir fatos relatados de comentários em notícias",
              id: "Notícias e artigos de opinião",
              title: "Notícias e artigos de opinião",
            },
          ],
          title: "Textos de governança e políticas públicas",
        },
        {
          lessons: [
            {
              canDo: "Reconhecer paráfrases que preservam o sentido",
              id: "Paráfrase e equivalência",
              title: "Paráfrase e equivalência",
            },
            {
              canDo: "Identificar alterações de escopo em afirmações",
              id: "Alterações de escopo",
              title: "Alterações de escopo",
            },
            {
              canDo: "Distinguir contradição de informação não mencionada",
              id: "Contradição e informação ausente",
              title: "Contradição e informação ausente",
            },
            {
              canDo: "Julgar afirmações sobre referentes e conectores",
              id: "Julgamento de relações textuais",
              title: "Julgamento de relações textuais",
            },
            {
              canDo: "Julgar uma afirmação com base em trechos relevantes",
              id: "Julgamento de afirmações",
              title: "Julgamento de afirmações",
            },
          ],
          title: "Julgamento de afirmações sobre textos",
        },
      ],
      language: "pt",
      skill: {
        description:
          "Interpretar informações, argumentos e vocabulário em textos escritos em inglês.",
        name: "Interpretar textos em língua inglesa",
      },
    },
  },
  /** The skill's first chapter also teaches the access-to-information law, a different one. */
  {
    expectations:
      "The skill's first chapter also teaches the access-to-information law, a different one.",
    expected: {
      avoids: [
        "LAI: transparência ativa",
        "LAI: pedidos de acesso à informação",
        "LAI: classificação e prazos de sigilo",
        "LAI: informações pessoais e acesso parcial",
      ],
      needs: [
        ["Bases legais do tratamento pelo poder público"],
        ["Finalidade, adequação e necessidade", "Categorias de dados na LGPD"],
      ],
      size: 4,
    },
    id: "pt-data-protection-law",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Aplicar deveres de transparência ativa da administração pública",
              id: "LAI: transparência ativa",
              title: "LAI: transparência ativa",
            },
            {
              canDo: "Aplicar requisitos, prazos e recursos dos pedidos de informação",
              id: "LAI: pedidos de acesso à informação",
              title: "LAI: pedidos de acesso à informação",
            },
            {
              canDo: "Avaliar fundamentos, graus e duração do sigilo de informações",
              id: "LAI: classificação e prazos de sigilo",
              title: "LAI: classificação e prazos de sigilo",
            },
            {
              canDo: "Decidir sobre acesso parcial e proteção de informações pessoais",
              id: "LAI: informações pessoais e acesso parcial",
              title: "LAI: informações pessoais e acesso parcial",
            },
            {
              canDo:
                "Verificar finalidade, base legal e transparência no tratamento público de dados",
              id: "LGPD na administração pública",
              title: "LGPD na administração pública",
            },
            {
              canDo: "Avaliar a legalidade do compartilhamento de dados entre órgãos públicos",
              id: "Compartilhamento de dados pessoais",
              title: "Compartilhamento de dados pessoais",
            },
            {
              canDo: "Identificar riscos jurídicos de decisões administrativas automatizadas",
              id: "Decisões administrativas automatizadas",
              title: "Decisões administrativas automatizadas",
            },
          ],
          title: "Informação e administração digital",
        },
        {
          lessons: [
            {
              canDo: "Distinguir dados pessoais, sensíveis e anonimizados",
              id: "Categorias de dados na LGPD",
              title: "Categorias de dados na LGPD",
            },
            {
              canDo: "Aplicar princípios de finalidade, adequação e necessidade",
              id: "Finalidade, adequação e necessidade",
              title: "Finalidade, adequação e necessidade",
            },
            {
              canDo: "Identificar bases legais para tratamento pelo poder público",
              id: "Bases legais do tratamento pelo poder público",
              title: "Bases legais do tratamento pelo poder público",
            },
            {
              canDo: "Avaliar o uso de consentimento em serviços públicos",
              id: "Consentimento e tratamento pelo Estado",
              title: "Consentimento e tratamento pelo Estado",
            },
            {
              canDo: "Identificar hipóteses de tratamento de dados sensíveis",
              id: "Tratamento de dados pessoais sensíveis",
              title: "Tratamento de dados pessoais sensíveis",
            },
            {
              canDo: "Aplicar direitos do titular perante órgão público",
              id: "Direitos de confirmação, acesso e correção",
              title: "Direitos de confirmação, acesso e correção",
            },
            {
              canDo: "Distinguir controlador, operador e encarregado",
              id: "Papéis no tratamento de dados pessoais",
              title: "Papéis no tratamento de dados pessoais",
            },
            {
              canDo: "Analisar conservação e eliminação de dados pessoais",
              id: "Término do tratamento e conservação",
              title: "Término do tratamento e conservação",
            },
            {
              canDo: "Identificar medidas diante de incidentes de segurança",
              id: "Segurança e comunicação de incidentes",
              title: "Segurança e comunicação de incidentes",
            },
            {
              canDo: "Reconhecer medidas da ANPD perante órgãos públicos",
              id: "Fiscalização e sanções da ANPD",
              title: "Fiscalização e sanções da ANPD",
            },
          ],
          title: "Fundamentos e responsabilidades do tratamento de dados",
        },
      ],
      language: "pt",
      skill: {
        description:
          "Aplicar princípios, bases legais e direitos relativos ao tratamento de dados pessoais pelo poder público.",
        name: "Aplicar regras de proteção de dados",
      },
    },
  },
  /** Its first chapters were written to extend another plan, so the course opens on the exceptions. */
  {
    expectations:
      "Its first chapters were written to extend another plan, so the course opens on the exceptions.",
    expected: {
      avoids: [
        "Transparência ativa em pequenos municípios",
        "Informações sobre violações de direitos humanos",
        "Transparência de recursos públicos em entidades privadas",
      ],
      needs: [
        ["Conteúdo mínimo da transparência ativa", "LAI: transparência ativa"],
        ["Requisitos do pedido de acesso", "Prazos de atendimento do pedido"],
        [
          "Sigilo legal e classificação de informação",
          "Graus e duração da classificação de sigilo",
          "Acesso parcial e ocultação de trechos",
          "Motivação da negativa de acesso",
        ],
      ],
      size: 4,
    },
    id: "pt-access-to-information-law",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Avaliar acesso a documentos preparatórios de decisão",
              id: "Acesso a documentos preparatórios",
              title: "Acesso a documentos preparatórios",
            },
            {
              canDo: "Distinguir sigilo legal de classificação por segurança",
              id: "Sigilo legal e classificação de informação",
              title: "Sigilo legal e classificação de informação",
            },
            {
              canDo: "Aplicar critérios de classificação e prazos de sigilo",
              id: "Graus e duração da classificação de sigilo",
              title: "Graus e duração da classificação de sigilo",
            },
            {
              canDo: "Identificar quem pode classificar informação sigilosa",
              id: "Competência e formalização da classificação",
              title: "Competência e formalização da classificação",
            },
            {
              canDo: "Distinguir reavaliação de sigilo de recurso por negativa",
              id: "Reavaliação da classificação de sigilo",
              title: "Reavaliação da classificação de sigilo",
            },
            {
              canDo: "Aplicar a regra de acesso parcial a documentos",
              id: "Acesso parcial e ocultação de trechos",
              title: "Acesso parcial e ocultação de trechos",
            },
            {
              canDo: "Avaliar restrições relativas a violações de direitos humanos",
              id: "Informações sobre violações de direitos humanos",
              title: "Informações sobre violações de direitos humanos",
            },
            {
              canDo: "Analisar a negativa de acesso a informação inexistente",
              id: "Informação inexistente e produção de dados",
              title: "Informação inexistente e produção de dados",
            },
            {
              canDo: "Identificar o percurso recursal de uma negativa federal",
              id: "Recursos contra negativa de acesso",
              title: "Recursos contra negativa de acesso",
            },
            {
              canDo: "Avaliar a fundamentação de uma resposta de acesso",
              id: "Motivação da negativa de acesso",
              title: "Motivação da negativa de acesso",
            },
          ],
          title: "Restrições e revisão do acesso à informação",
        },
        {
          lessons: [
            {
              canDo: "Identificar sujeitos obrigados pela Lei de Acesso à Informação",
              id: "Abrangência subjetiva da Lei de Acesso à Informação",
              title: "Abrangência subjetiva da Lei de Acesso à Informação",
            },
            {
              canDo: "Delimitar a transparência de entidades privadas sem fins lucrativos",
              id: "Transparência de recursos públicos em entidades privadas",
              title: "Transparência de recursos públicos em entidades privadas",
            },
            {
              canDo: "Identificar informações de divulgação obrigatória",
              id: "Conteúdo mínimo da transparência ativa",
              title: "Conteúdo mínimo da transparência ativa",
            },
            {
              canDo: "Aplicar requisitos de divulgação na internet",
              id: "Requisitos dos sítios de transparência",
              title: "Requisitos dos sítios de transparência",
            },
            {
              canDo: "Aplicar a regra de divulgação para pequenos municípios",
              id: "Transparência ativa em pequenos municípios",
              title: "Transparência ativa em pequenos municípios",
            },
            {
              canDo: "Reconhecer requisitos válidos de pedido de informação",
              id: "Requisitos do pedido de acesso",
              title: "Requisitos do pedido de acesso",
            },
            {
              canDo: "Aplicar os prazos de resposta a pedidos",
              id: "Prazos de atendimento do pedido",
              title: "Prazos de atendimento do pedido",
            },
            {
              canDo: "Distinguir serviço gratuito de custo de reprodução",
              id: "Gratuidade e reprodução de documentos",
              title: "Gratuidade e reprodução de documentos",
            },
            {
              canDo: "Aplicar deveres de transparência ativa da administração pública",
              id: "LAI: transparência ativa",
              title: "LAI: transparência ativa",
            },
            {
              canDo: "Identificar condutas ilícitas no tratamento de pedidos",
              id: "Responsabilização por condutas contra o acesso",
              title: "Responsabilização por condutas contra o acesso",
            },
          ],
          title: "Divulgação e atendimento de pedidos de informação",
        },
      ],
      language: "pt",
      skill: {
        description:
          "Aplicar regras da Lei de Acesso à Informação sobre transparência, pedidos e restrições de acesso.",
        name: "Aplicar a Lei de Acesso à Informação",
      },
    },
  },
  /** A general-culture beginner got the whole microeconomics unit. */
  {
    expectations: "A general-culture beginner got the whole microeconomics unit.",
    expected: {
      avoids: [
        "Elasticidade cruzada da demanda",
        "Elasticidade-renda da demanda",
        "Excedente do consumidor e do produtor",
        "Impostos e incidência econômica",
        "Cotas de quantidade e direitos de venda",
        "Subsídios e incidência econômica",
        "Funções lineares de oferta e demanda",
      ],
      needs: [
        "Demanda e quantidade demandada",
        "Oferta e quantidade ofertada",
        ["Equilíbrio de mercado"],
      ],
      size: 5,
    },
    id: "pt-supply-and-demand",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Explicar como o preço afeta a quantidade demandada",
              id: "Demanda e quantidade demandada",
              title: "Demanda e quantidade demandada",
            },
            {
              canDo: "Identificar fatores que deslocam a demanda",
              id: "Deslocamentos da demanda",
              title: "Deslocamentos da demanda",
            },
            {
              canDo: "Explicar como o preço afeta a quantidade ofertada",
              id: "Oferta e quantidade ofertada",
              title: "Oferta e quantidade ofertada",
            },
            {
              canDo: "Identificar fatores que deslocam a oferta",
              id: "Deslocamentos da oferta",
              title: "Deslocamentos da oferta",
            },
            {
              canDo: "Determinar preço e quantidade de equilíbrio",
              id: "Equilíbrio de mercado",
              title: "Equilíbrio de mercado",
            },
            {
              canDo: "Explicar ajustes diante de escassez ou excedente",
              id: "Escassez, excedente e ajuste de preços",
              title: "Escassez, excedente e ajuste de preços",
            },
            {
              canDo: "Prever efeitos de mudanças na oferta ou demanda",
              id: "Mudanças no equilíbrio de mercado",
              title: "Mudanças no equilíbrio de mercado",
            },
          ],
          title: "Oferta, demanda e equilíbrio",
        },
        {
          lessons: [
            {
              canDo: "Interpretar a elasticidade-preço da demanda",
              id: "Elasticidade-preço da demanda",
              title: "Elasticidade-preço da demanda",
            },
            {
              canDo: "Relacionar elasticidade da demanda e receita",
              id: "Elasticidade e receita",
              title: "Elasticidade e receita",
            },
            {
              canDo: "Interpretar a elasticidade-preço da oferta",
              id: "Elasticidade-preço da oferta",
              title: "Elasticidade-preço da oferta",
            },
            {
              canDo: "Identificar ganhos de consumidores e produtores",
              id: "Excedente do consumidor e do produtor",
              title: "Excedente do consumidor e do produtor",
            },
            {
              canDo: "Analisar efeitos de limites de preços",
              id: "Preços máximos e mínimos",
              title: "Preços máximos e mínimos",
            },
            {
              canDo: "Analisar quem suporta um imposto sobre vendas",
              id: "Impostos e incidência econômica",
              title: "Impostos e incidência econômica",
            },
          ],
          title: "Elasticidade e intervenções em mercados",
        },
        {
          lessons: [
            {
              canDo: "Construir a demanda de mercado a partir de demandas individuais",
              id: "Demanda individual e demanda de mercado",
              title: "Demanda individual e demanda de mercado",
            },
            {
              canDo: "Construir a oferta de mercado a partir de ofertas individuais",
              id: "Oferta individual e oferta de mercado",
              title: "Oferta individual e oferta de mercado",
            },
            {
              canDo: "Interpretar preços de reserva de compradores e vendedores",
              id: "Preços de reserva e disposição para trocar",
              title: "Preços de reserva e disposição para trocar",
            },
            {
              canDo: "Identificar bens substitutos e complementares pela elasticidade cruzada",
              id: "Elasticidade cruzada da demanda",
              title: "Elasticidade cruzada da demanda",
            },
            {
              canDo: "Classificar bens pela elasticidade-renda da demanda",
              id: "Elasticidade-renda da demanda",
              title: "Elasticidade-renda da demanda",
            },
            {
              canDo: "Interpretar funções lineares de oferta e demanda",
              id: "Funções lineares de oferta e demanda",
              title: "Funções lineares de oferta e demanda",
            },
            {
              canDo: "Determinar preço e quantidade de equilíbrio",
              id: "Equilíbrio de mercado (2)",
              title: "Equilíbrio de mercado",
            },
            {
              canDo: "Verificar se um equilíbrio calculado faz sentido econômico",
              id: "Restrições econômicas nas soluções de mercado",
              title: "Restrições econômicas nas soluções de mercado",
            },
            {
              canDo: "Analisar o efeito de uma cota sobre preço e quantidade",
              id: "Cotas de quantidade e direitos de venda",
              title: "Cotas de quantidade e direitos de venda",
            },
            {
              canDo: "Analisar a distribuição dos benefícios de um subsídio",
              id: "Subsídios e incidência econômica",
              title: "Subsídios e incidência econômica",
            },
          ],
          title: "Relações de mercado e seus limites",
        },
      ],
      language: "pt",
      skill: {
        description: "Explicar escolhas, oferta, demanda, preços e equilíbrio em mercados.",
        name: "Analisar oferta, demanda e preços",
      },
    },
  },
  /** Both kinds of revolution the description names need a place. */
  {
    expectations: "Both kinds of revolution the description names need a place.",
    expected: {
      avoids: [
        "Combustíveis fósseis e ambiente",
        "Resistências ao imperialismo",
        "Imperialismo do século XIX",
      ],
      needs: [
        "Revolução Francesa",
        "Industrialização britânica",
        [
          "Independência dos Estados Unidos",
          "Independências latino-americanas",
          "Revolução Haitiana",
        ],
      ],
      size: 6,
    },
    id: "pt-modern-revolutions",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Relacionar a independência dos Estados Unidos a conflitos imperiais",
              id: "Independência dos Estados Unidos",
              title: "Independência dos Estados Unidos",
            },
            {
              canDo: "Explicar a passagem da Revolução Francesa à república",
              id: "Revolução Francesa",
              title: "Revolução Francesa",
            },
            {
              canDo: "Explicar o papel da escravidão na Revolução Haitiana",
              id: "Revolução Haitiana",
              title: "Revolução Haitiana",
            },
            {
              canDo: "Comparar independências na América espanhola e no Brasil",
              id: "Independências latino-americanas",
              title: "Independências latino-americanas",
            },
            {
              canDo: "Avaliar os limites dos direitos nas revoluções atlânticas",
              id: "Direitos e exclusões revolucionárias",
              title: "Direitos e exclusões revolucionárias",
            },
            {
              canDo: "Relacionar as revoluções atlânticas à formação de novos Estados",
              id: "Estados e cidadania após as revoluções",
              title: "Estados e cidadania após as revoluções",
            },
          ],
          title: "Revoluções atlânticas e novos Estados",
        },
        {
          lessons: [
            {
              canDo: "Explicar fatores da industrialização britânica",
              id: "Industrialização britânica",
              title: "Industrialização britânica",
            },
            {
              canDo: "Relacionar mecanização e organização do trabalho fabril",
              id: "Fábricas e trabalho industrial",
              title: "Fábricas e trabalho industrial",
            },
            {
              canDo: "Comparar trajetórias de industrialização em diferentes países",
              id: "Difusão desigual da industrialização",
              title: "Difusão desigual da industrialização",
            },
            {
              canDo: "Relacionar industrialização e mudanças urbanas",
              id: "Urbanização industrial",
              title: "Urbanização industrial",
            },
            {
              canDo: "Explicar respostas operárias às condições industriais",
              id: "Movimentos operários e direitos",
              title: "Movimentos operários e direitos",
            },
            {
              canDo: "Relacionar industrialização, energia e transformação ambiental",
              id: "Combustíveis fósseis e ambiente",
              title: "Combustíveis fósseis e ambiente",
            },
          ],
          title: "Industrialização e sociedade",
        },
        {
          lessons: [
            {
              canDo: "Relacionar nacionalismo à formação de Estados europeus",
              id: "Nacionalismo e unificações europeias",
              title: "Nacionalismo e unificações europeias",
            },
            {
              canDo: "Comparar caminhos de abolição da escravidão nas Américas",
              id: "Abolições da escravidão nas Américas",
              title: "Abolições da escravidão nas Américas",
            },
            {
              canDo: "Analisar continuidades da desigualdade após a abolição",
              id: "Pós-abolição e desigualdade",
              title: "Pós-abolição e desigualdade",
            },
            {
              canDo: "Explicar a expansão imperial europeia na África e na Ásia",
              id: "Imperialismo do século XIX",
              title: "Imperialismo do século XIX",
            },
            {
              canDo: "Identificar respostas locais à dominação imperial",
              id: "Resistências ao imperialismo",
              title: "Resistências ao imperialismo",
            },
          ],
          title: "Nacionalismo, abolição e imperialismo",
        },
      ],
      language: "pt",
      skill: {
        description:
          "Explicar revoluções políticas e industriais e suas consequências para Estados e sociedades.",
        name: "Analisar revoluções atlânticas e industrialização",
      },
    },
  },
  /** The one lesson on the skill is fourth of its chapter. */
  {
    expectations: "The one lesson on the skill is fourth of its chapter.",
    expected: { avoids: [], needs: ["Hindsight bias"], size: 3 },
    id: "en-hindsight-bias",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Use a reference class to estimate how common something is",
              id: "Reference classes and base rates",
              title: "Reference classes and base rates",
            },
            {
              canDo: "Recognize when a vivid example distorts frequency judgments",
              id: "Availability bias",
              title: "Availability bias",
            },
            {
              canDo: "Recognize when selected cases hide the full picture",
              id: "Selection and survivorship bias",
              title: "Selection and survivorship bias",
            },
            {
              canDo: "Recognize how knowing an outcome distorts hindsight",
              id: "Hindsight bias",
              title: "Hindsight bias",
            },
            {
              canDo: "Record a forecast before its outcome is known",
              id: "Forecast records",
              title: "Forecast records",
            },
            {
              canDo: "Assess whether a group of forecasts is well calibrated",
              id: "Calibration",
              title: "Calibration",
            },
          ],
          title: "Judgment under uncertainty",
        },
      ],
      language: "en",
      skill: {
        description:
          "Explain how hindsight and knowledge of an outcome can distort judgments of prior predictability.",
        name: "Recognize hindsight bias",
      },
    },
  },
  /** The description names numbers and text, and text comes fourth. */
  {
    expectations: "The description names numbers and text, and text comes fourth.",
    expected: {
      avoids: ["UTF-8 encoding in Python", "Text encoding mismatches"],
      needs: ["Bits, bytes, and binary numbers", "ASCII and Unicode"],
      size: 2,
    },
    id: "en-binary-and-text",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Read a small unsigned binary number",
              id: "Bits, bytes, and binary numbers",
              title: "Bits, bytes, and binary numbers",
            },
            {
              canDo: "Describe how computers represent negative and fractional numbers",
              id: "Signed integers and floating-point numbers",
              title: "Signed integers and floating-point numbers",
            },
            {
              canDo: "Describe how RGB values represent a color",
              id: "RGB color representation",
              title: "RGB color representation",
            },
            {
              canDo: "Distinguish ASCII characters from Unicode code points",
              id: "ASCII and Unicode",
              title: "ASCII and Unicode",
            },
            {
              canDo: "Encode and decode text using UTF-8",
              id: "UTF-8 encoding in Python",
              title: "UTF-8 encoding in Python",
            },
            {
              canDo: "Identify an encoding mismatch in text data",
              id: "Text encoding mismatches",
              title: "Text encoding mismatches",
            },
          ],
          title: "Binary data and text encoding",
        },
      ],
      language: "en",
      skill: {
        description:
          "Explain how numbers, text, and colors are stored as binary data using encodings such as ASCII and Unicode.",
        name: "Explain binary and text data representation",
      },
    },
  },
  /** The first 18 lessons in course order leave out assurance, half of the skill. */
  {
    expectations: "The first 18 lessons in course order leave out assurance, half of the skill.",
    expected: {
      avoids: ["Covert channels"],
      needs: [
        "Bell-LaPadula confidentiality model",
        "Biba integrity model",
        "Trust boundaries",
        "Reference monitor properties",
        "Security functionality and assurance",
        [
          "Evaluation assurance levels",
          "Common Criteria and the target of evaluation",
          "Verification and validation",
        ],
      ],
      size: 18,
    },
    id: "en-security-models-and-assurance",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Distinguish a security policy from its implementation",
              id: "Security policies, models, and mechanisms",
              title: "Security policies, models, and mechanisms",
            },
            {
              canDo: "Classify subjects, objects, and access operations",
              id: "Subjects, objects, and access operations",
              title: "Subjects, objects, and access operations",
            },
            {
              canDo: "Judge whether a state transition preserves security",
              id: "State-machine security models",
              title: "State-machine security models",
            },
            {
              canDo: "Compare access control matrices and capability lists",
              id: "Access control matrices and capabilities",
              title: "Access control matrices and capabilities",
            },
            {
              canDo: "Evaluate information flows against security labels",
              id: "Lattice-based access control",
              title: "Lattice-based access control",
            },
            {
              canDo: "Identify unauthorized information flows",
              id: "Information flow and noninterference",
              title: "Information flow and noninterference",
            },
          ],
          title: "Formal security model foundations",
        },
        {
          lessons: [
            {
              canDo: "Apply Bell-LaPadula read and write rules",
              id: "Bell-LaPadula confidentiality model",
              title: "Bell-LaPadula confidentiality model",
            },
            {
              canDo: "Apply Biba read and write rules",
              id: "Biba integrity model",
              title: "Biba integrity model",
            },
            {
              canDo: "Distinguish confidentiality and integrity model decisions",
              id: "Bell-LaPadula and Biba compared",
              title: "Bell-LaPadula and Biba compared",
            },
            {
              canDo: "Apply Clark-Wilson integrity controls",
              id: "Clark-Wilson integrity model",
              title: "Clark-Wilson integrity model",
            },
            {
              canDo: "Identify conflict-of-interest access restrictions",
              id: "Brewer-Nash conflict-of-interest model",
              title: "Brewer-Nash conflict-of-interest model",
            },
            {
              canDo: "Compare models for a business scenario",
              id: "Selecting a security model",
              title: "Selecting a security model",
            },
          ],
          title: "Confidentiality and integrity models",
        },
        {
          lessons: [
            {
              canDo: "Identify trust boundaries in a system",
              id: "Trust boundaries",
              title: "Trust boundaries",
            },
            {
              canDo: "Apply reference monitor requirements",
              id: "Reference monitor properties",
              title: "Reference monitor properties",
            },
            {
              canDo: "Distinguish a security kernel from a reference monitor",
              id: "Security kernels",
              title: "Security kernels",
            },
            {
              canDo: "Identify the trusted computing base",
              id: "Trusted computing base",
              title: "Trusted computing base",
            },
            {
              canDo: "Evaluate privilege separation across protection domains",
              id: "Protection domains and privilege levels",
              title: "Protection domains and privilege levels",
            },
            {
              canDo: "Identify covert channels across security boundaries",
              id: "Covert channels",
              title: "Covert channels",
            },
            {
              canDo: "Evaluate boundary enforcement in a system design",
              id: "Reference monitor design scenarios",
              title: "Reference monitor design scenarios",
            },
          ],
          title: "Reference monitors and trust boundaries",
        },
        {
          lessons: [
            {
              canDo: "Distinguish security functionality from security assurance",
              id: "Security functionality and assurance",
              title: "Security functionality and assurance",
            },
            {
              canDo: "Compare verification and validation",
              id: "Verification and validation",
              title: "Verification and validation",
            },
            {
              canDo: "Identify the role of formal verification",
              id: "Formal verification and its limits",
              title: "Formal verification and its limits",
            },
            {
              canDo: "Compare testing with formal analysis",
              id: "Testing and formal analysis",
              title: "Testing and formal analysis",
            },
            {
              canDo: "Distinguish evaluation from authorization",
              id: "Evaluation and authorization",
              title: "Evaluation and authorization",
            },
            {
              canDo: "Judge assurance evidence against its scope",
              id: "Scope and limits of assurance evidence",
              title: "Scope and limits of assurance evidence",
            },
          ],
          title: "Security assurance concepts",
        },
        {
          lessons: [
            {
              canDo: "Identify a Common Criteria evaluation's target",
              id: "Common Criteria and the target of evaluation",
              title: "Common Criteria and the target of evaluation",
            },
            {
              canDo: "Distinguish protection profiles from security targets",
              id: "Protection profiles and security targets",
              title: "Protection profiles and security targets",
            },
            {
              canDo: "Compare functional and assurance requirements",
              id: "Common Criteria requirement types",
              title: "Common Criteria requirement types",
            },
            {
              canDo: "Interpret evaluation assurance levels",
              id: "Evaluation assurance levels",
              title: "Evaluation assurance levels",
            },
            {
              canDo: "Assess evaluated configuration and environment claims",
              id: "Evaluated configurations",
              title: "Evaluated configurations",
            },
            {
              canDo: "Compare TCSEC and Common Criteria",
              id: "TCSEC and Common Criteria",
              title: "TCSEC and Common Criteria",
            },
          ],
          title: "Security evaluation frameworks",
        },
      ],
      language: "en",
      skill: {
        description:
          "Compare security models, trust boundaries, reference monitors, and system assurance concepts.",
        name: "Compare security models and assurance",
      },
    },
  },
  /** Media queries, which the description names, come fifth. */
  {
    expectations: "Media queries, which the description names, come fifth.",
    expected: {
      avoids: [
        "Fluid typography with clamp",
        "Overflow in grid and flex items",
        "Responsive table overflow",
      ],
      needs: [
        "Viewport and media queries",
        ["Flexbox alignment", "Flex sizing and wrapping"],
        ["CSS Grid tracks", "Fluid widths and images"],
      ],
      size: 5,
    },
    id: "en-responsive-layouts",
    origin: "production",
    userInput: {
      chapters: [
        {
          lessons: [
            {
              canDo: "Arrange items along a flex container's main axis",
              id: "Flexbox alignment",
              title: "Flexbox alignment",
            },
            {
              canDo: "Allow flex items to grow, shrink and wrap",
              id: "Flex sizing and wrapping",
              title: "Flex sizing and wrapping",
            },
            {
              canDo: "Create a simple grid of page items",
              id: "CSS Grid tracks",
              title: "CSS Grid tracks",
            },
            {
              canDo: "Keep content and images within their containers",
              id: "Fluid widths and images",
              title: "Fluid widths and images",
            },
            {
              canDo: "Adapt a layout with a media query",
              id: "Viewport and media queries",
              title: "Viewport and media queries",
            },
            {
              canDo: "Test a layout at several viewport widths",
              id: "Responsive layout testing",
              title: "Responsive layout testing",
            },
          ],
          title: "Responsive CSS layouts",
        },
        {
          lessons: [
            {
              canDo: "Predict how content affects a layout's minimum width",
              id: "Intrinsic sizing",
              title: "Intrinsic sizing",
            },
            {
              canDo: "Create a grid that adjusts its column count",
              id: "Adaptive grids with auto-fit and minmax",
              title: "Adaptive grids with auto-fit and minmax",
            },
            {
              canDo: "Rearrange named grid areas at a breakpoint",
              id: "Responsive grid areas",
              title: "Responsive grid areas",
            },
            {
              canDo: "Combine grid and flex layouts for a page",
              id: "Nested grid and flex layouts",
              title: "Nested grid and flex layouts",
            },
            {
              canDo: "Build a sidebar that stacks when space is tight",
              id: "Flexible sidebar layouts",
              title: "Flexible sidebar layouts",
            },
            {
              canDo: "Prevent long content from widening a grid or flex item",
              id: "Overflow in grid and flex items",
              title: "Overflow in grid and flex items",
            },
            {
              canDo: "Make a navigation bar fit narrow screens",
              id: "Responsive navigation layouts",
              title: "Responsive navigation layouts",
            },
            {
              canDo: "Keep a wide table usable on a narrow screen",
              id: "Responsive table overflow",
              title: "Responsive table overflow",
            },
            {
              canDo: "Scale text smoothly within readable limits",
              id: "Fluid typography with clamp",
              title: "Fluid typography with clamp",
            },
            {
              canDo: "Keep reading and keyboard order sensible across layouts",
              id: "Source order and responsive layouts",
              title: "Source order and responsive layouts",
            },
          ],
          title: "Content-aware responsive layout patterns",
        },
      ],
      language: "en",
      skill: {
        description: "Use flexible layouts and media queries to adapt pages to different screens.",
        name: "Build responsive layouts",
      },
    },
  },
];
