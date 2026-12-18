import { SCORING_SHEET_EXAMPLES } from "@zoonk/core/exams/essays/_test-utils/scoring-sheets";
import { type Basis, type WritingCase, basis, points } from "./shared";

const enem = SCORING_SHEET_EXAMPLES.enem.grading;

function essay(descriptions: string[]): Basis {
  return basis({
    aspects: descriptions.map((description, index) => ({
      criterionId: `c${index + 1}`,
      description,
      kind: "judgedScale",
      points: null,
    })),
    criteria: enem.criteria.map(({ id, text }) => ({ id, name: text, points: 200 })),
    grading: enem,
    lines: 30,
    taskKey: "enem-essay",
    title: "Redação",
    total: 1000,
  });
}

const rivers = {
  basis: essay([
    "Domínio da modalidade escrita formal, observando a construção sintática, a escolha de registro e as convenções da escrita.",
    "Compreensão dos desafios para a preservação dos rios urbanos no Brasil e desenvolvimento do tema em texto dissertativo-argumentativo, com repertório sociocultural produtivo.",
    "Seleção e organização de informações e argumentos consistentes em defesa de um ponto de vista sobre a preservação dos rios urbanos.",
    "Articulação das partes do texto por meio de recursos coesivos diversificados e adequados à argumentação.",
    "Proposta de intervenção relacionada ao problema discutido e respeitosa aos direitos humanos, com ação, agente, meio, finalidade e detalhamento válidos.",
  ]),
  context:
    "TEXTO I\n\nOs rios urbanos atravessam espaços de moradia, trabalho e circulação. Além de integrar os ecossistemas, relacionam-se ao abastecimento de água, à paisagem e à vida das comunidades próximas.\n\nTEXTO II\n\nA ocupação das cidades pode alterar os cursos d’água. O lançamento de esgoto e resíduos, a retirada da vegetação das margens e a impermeabilização do solo estão entre os problemas que dificultam sua conservação. Enfrentá-los exige considerar tanto a infraestrutura urbana quanto as necessidades da população.",
  keyPoints: [
    "O texto deve discutir desafios para a preservação dos rios urbanos no Brasil, e não apenas a importância da água ou problemas ambientais em geral.",
    "O lançamento de esgoto sem tratamento pode comprometer a qualidade da água dos rios urbanos.",
    "A retirada da vegetação das margens pode favorecer a erosão e o assoreamento.",
    "A impermeabilização do solo reduz a infiltração da água e pode intensificar o escoamento superficial.",
    "A Constituição Federal, no artigo 225, reconhece o direito ao meio ambiente ecologicamente equilibrado e atribui ao poder público e à coletividade o dever de defendê-lo e preservá-lo; essa referência pode ser usada produtivamente na argumentação.",
    "Uma intervenção possível é a ampliação da coleta e do tratamento de esgoto pelas autoridades competentes, com planejamento e investimentos em infraestrutura, para reduzir a poluição dos rios.",
    "Outras propostas pertinentes podem abordar, por exemplo, a recuperação das margens ou a gestão de resíduos, desde que relacionadas ao problema discutido e respeitosas aos direitos humanos.",
  ],
  language: "pt",
  numeric: true,
  question:
    "A partir da leitura dos textos motivadores e de seus conhecimentos, redija texto dissertativo-argumentativo, em modalidade escrita formal da língua portuguesa, sobre o tema “Desafios para a preservação dos rios urbanos no Brasil”, apresentando proposta de intervenção que respeite os direitos humanos.",
};

const libraries = {
  basis: essay([
    "Domínio da modalidade escrita formal da língua portuguesa, considerando a construção sintática e a presença, a diversidade e a frequência de desvios.",
    "Desenvolvimento do tema da valorização das bibliotecas públicas no Brasil em texto dissertativo-argumentativo, com repertório sociocultural pertinente e produtivo.",
    "Seleção e organização de informações e argumentos consistentes em defesa de um ponto de vista sobre a valorização das bibliotecas públicas.",
    "Articulação das ideias e das partes do texto por meio de recursos coesivos adequados e diversificados.",
    "Proposta de intervenção relacionada ao problema discutido, que respeite os direitos humanos e apresente ação, agente, meio de execução, finalidade e detalhamento válidos.",
  ]),
  context:
    "TEXTO I\n\nBibliotecas públicas podem reunir livros, jornais e outros materiais, além de oferecer espaços de estudo, atividades culturais e acesso a recursos digitais. Seu papel não se limita ao empréstimo de obras: elas também podem favorecer o encontro entre leitores e a circulação de conhecimentos.\n\nTEXTO II\n\nPara que uma biblioteca seja efetivamente utilizada, não basta que exista. Sua localização, seus horários, a acessibilidade do espaço, a atualização do acervo e a divulgação das atividades podem influenciar a relação da comunidade com esse equipamento cultural.\n\nTEXTO III\n\nA Constituição Federal brasileira estabelece que o Estado garantirá a todos o pleno exercício dos direitos culturais e o acesso às fontes da cultura nacional.",
  keyPoints: [
    "O tema exige discutir a valorização das bibliotecas públicas no Brasil, e não apenas a importância geral da leitura ou da cultura.",
    "Uma tese possível é que a valorização depende tanto de condições adequadas de funcionamento quanto da aproximação entre as bibliotecas e suas comunidades.",
    "A inadequação de horários, espaços ou acervos pode ser discutida como obstáculo ao uso das bibliotecas, desde que relacionada ao argumento.",
    "Atividades culturais e ações de divulgação podem aproximar a população das bibliotecas e ampliar o reconhecimento de sua função social.",
    "O direito de acesso às fontes da cultura nacional, previsto no artigo 215 da Constituição Federal, pode servir como repertório se for relacionado produtivamente à tese.",
    "Uma intervenção possível é que secretarias municipais de cultura ampliem a divulgação das bibliotecas por meio de parcerias com escolas e associações de bairro, para incentivar o uso desses espaços.",
    "A especificação de uma atividade, como visitas mediadas para estudantes, pode detalhar a intervenção proposta.",
    "Outras teses, repertórios e intervenções pertinentes devem ser aceitos, desde que sustentados e compatíveis com os direitos humanos.",
  ],
  language: "pt",
  numeric: true,
  question:
    "A partir da leitura dos textos motivadores e de seus conhecimentos, redija texto dissertativo-argumentativo em modalidade escrita formal da língua portuguesa sobre o tema “Desafios para a valorização das bibliotecas públicas no Brasil”, apresentando proposta de intervenção que respeite os direitos humanos.",
};

const meals = {
  basis: essay([
    "Domínio da modalidade escrita formal do português, considerando a construção dos períodos, a escolha de registro e as convenções da escrita.",
    "Desenvolvimento do tema da redução do desperdício de alimentos no Brasil em texto dissertativo-argumentativo, com repertório sociocultural pertinente e produtivo.",
    "Seleção e organização de informações e argumentos consistentes em defesa de um ponto de vista sobre os desafios de reduzir o desperdício de alimentos no Brasil.",
    "Articulação das partes do texto e das ideias por meio de recursos coesivos diversificados e adequados à argumentação.",
    "Proposta de intervenção relacionada ao problema abordado e respeitosa aos direitos humanos, com ação, agente, meio, finalidade e detalhamento válidos.",
  ]),
  context:
    "TEXTO I\n\nO caminho dos alimentos até a mesa envolve transporte, armazenamento, comercialização e preparo. Em diferentes etapas, produtos próprios para consumo podem ser descartados, inclusive por problemas de conservação ou por não atenderem a padrões de aparência.\n\nTEXTO II\n\nReduzir o desperdício não depende apenas das escolhas feitas em casa. Planejamento de compras e aproveitamento dos alimentos podem ser combinados com iniciativas de produtores, comerciantes, organizações sociais e poder público.",
  keyPoints: [
    "O texto deve abordar os desafios para reduzir o desperdício de alimentos no Brasil, e não apenas a alimentação ou a fome em geral.",
    "Uma tese possível relaciona o desperdício tanto a dificuldades na conservação e distribuição quanto a práticas de compra e consumo.",
    "Uma linha de argumentação possível relaciona problemas de armazenamento e transporte ao descarte de alimentos ao longo da cadeia de abastecimento.",
    "Outra linha possível relaciona padrões de aparência e compras sem planejamento ao descarte de alimentos ainda próprios para consumo.",
    "Como repertório possível, o direito à alimentação está previsto entre os direitos sociais no artigo 6º da Constituição Federal; sua relação com o argumento deve ser desenvolvida, não apenas citada.",
    "Uma intervenção possível é a criação, por prefeituras em parceria com estabelecimentos comerciais, de canais para encaminhar excedentes próprios para consumo a organizações de distribuição de alimentos.",
    "O detalhamento dessa proposta pode especificar a coleta regular e os cuidados de conservação, com a finalidade de reduzir descartes e ampliar o aproveitamento dos alimentos.",
    "São aceitos outros argumentos, repertórios e intervenções pertinentes, consistentes e respeitosos aos direitos humanos.",
  ],
  language: "pt",
  numeric: true,
  question:
    "Com base nos textos motivadores e em seus conhecimentos, redija um texto dissertativo-argumentativo em modalidade escrita formal da língua portuguesa sobre o tema “Desafios para reduzir o desperdício de alimentos no Brasil”, apresentando proposta de intervenção que respeite os direitos humanos.",
};

const cebraspe = SCORING_SHEET_EXAMPLES.cebraspe.grading;

function question({
  aspects,
  total,
  title,
}: {
  aspects: Basis["aspects"];
  total: number;
  title: string;
}): Basis {
  const name = `Apresentação e estrutura textuais e desenvolvimento do tema totalizam a nota de domínio do conteúdo (NC), limitada a ${total},00 pontos`;

  return basis({
    aspects,
    criteria: [{ id: "content", name, points: total }],
    grading: {
      ...cebraspe,
      criteria: [
        {
          citation: { passage: name, sourceId: "notice" },
          id: "content",
          points: total,
          text: name,
        },
      ],
    },
    lines: 30,
    minimumWords: 20,
    taskKey: "writing",
    title,
    total,
  });
}

const access = {
  context:
    "Um sistema de ouvidoria permite que cada cidadão acompanhe suas manifestações pelo endereço /manifestacoes/{id}. Um analista percebeu que, trocando o número no endereço, qualquer usuário autenticado lê manifestações de outras pessoas. Servidores e auditores também usam o sistema; os auditores só podem ler.",
  keyPoints: [
    "Falha de controle de acesso em nível de objeto",
    "Verificação de autorização no servidor",
    "Testes com usuários de perfis diferentes",
  ],
  language: "pt",
  question:
    "Redija um texto dissertativo sobre a situação apresentada, abordando:\n\n1. a falha de controle de acesso e os riscos que ela traz; (20 pontos)\n2. uma solução de autorização no servidor compatível com as regras de acesso; (27 pontos)\n3. testes que verifiquem a solução e os resultados esperados. (20 pontos)",
};

export const FEEDBACK_CASES: WritingCase[] = [
  {
    expectations:
      "Name an action that would help the rivers in the heading. Quote both sides of one spelling or agreement change and use the correction in the example. Use Portuguese error names a school pupil knows, never “locução adverbial”. Give one concrete action for the government without listing requirements. If suggesting a different linking phrase, replace the old one with a fitting phrase absent from the answer.",
    expected: { earned: [1, 2, 3], feedbackLanguage: "pt", quotedSwapCriterion: "c1", zero: false },
    id: "feedback-rivers-pt",
    language: "pt",
    userInput: {
      ...rivers,
      text: `Os rios urbanos do Brasil sofrem a muito tempo com a poluição e o descaso. Em cidades como São Paulo, o rio Tietê virou simbolo de um problema que parece não ter solução, mas que na verdade é resultado de escolhas feitas pelo poder público e pela sociedade.

Em primeiro lugar, o crescimento desordenado das cidades fizeram com que muitas familias fossem morar nas margens dos rios, sem rede de esgoto. Com isso, os residuos são jogados direto na água. Além disso, as industrias também despejam produtos quimicos, o que piora a situação e prejudica a saúde de quem mora perto.

Outro ponto é a falta de consciencia da população. Muitas pessoas jogam lixo nas ruas e esse lixo acaba indo parar nos rios quando chove. Isso causa enchentes e doenças.

Portanto, é preciso que o governo faça alguma coisa para resolver o problema. Também é importante que as pessoas se concientizem e parem de poluir os rios, para que todos tenham um futuro melhor.
`,
    },
  },
  {
    expectations:
      "Show how to replace the discussion of rivers with one about libraries. Start the opening sentence without a linking phrase. Quote both sides of a language correction. When suggesting a different phrase, quote the original and replace it without repeating it.",
    expected: {
      earned: [3],
      feedbackLanguage: "pt",
      quotedSwapCriterion: "c1",
      zero: true,
      zeroKind: "offTopic",
    },
    id: "feedback-libraries-pt",
    language: "pt",
    userInput: {
      ...libraries,
      text: `O tema valorização das bibliotecas públicas e a situação dos rios urbanos do Brasil sofrem há muito tempo com a poluição e o descaso. Em cidades como São Paulo, o rio Tietê virou simbolo de um problema que parece não ter solução, mas que na verdade é resultado de escolhas feitas pelo poder público e pela sociedade.

Em primeiro lugar, o crescimento desordenado das cidades fizeram com que muitas familias fossem morar nas margens dos rios, sem rede de esgoto. Com isso, os residuos são jogados direto na água. Além disso, as industrias também despejam produtos quimicos, o que piora a situação e prejudica a saúde de quem mora perto.

Outro ponto é a falta de consciencia da população. Muitas pessoas jogam lixo nas ruas e esse lixo acaba indo parar nos rios quando chove. Isso causa enchentes e doenças.

Portanto, o Ministério das Cidades deve ampliar a rede de esgoto, por meio de investimentos anuais em obras de saneamento, para reduzir a poluição dos rios. Também é importante que as pessoas se concientizem e parem de poluir os rios, para que todos tenham um futuro melhor.`,
    },
  },
  {
    expectations:
      "Name one specific fact or source in the comment and use it in the example. If citing article 6 of the Constitution, name the right to food and connect it to school meals in both. Skip scoring terms and checklists even at full credit. Name the connection in the heading. If the tip mentions attendance, the example must cover it too.",
    expected: { earned: [0, 2, 3, 4], feedbackLanguage: "pt", zero: false },
    id: "feedback-school-meals-pt",
    language: "pt",
    userInput: {
      ...meals,
      text: `O desperdício de alimentos nas escolas brasileiras não começa no prato. Muitas cozinhas recebem uma previsão de alunos matriculados, mas não sabem quantos vão almoçar naquele dia. Assim, mesmo quando cada estudante come tudo o que pediu, sobram panelas de comida. Esse desencontro entre planejamento e presença exige a participação dos alunos na organização da merenda.
Além disso, servir a mesma quantidade para todas as idades aumenta o descarte. Uma criança que recebe uma porção grande pode não ter tempo de terminá-la no intervalo. Se puder pedir uma porção pequena e repetir, terá mais autonomia e continuará bem alimentada.
Por isso, as secretarias municipais de educação devem oferecer às escolas uma ferramenta simples para registrar a presença antes do almoço. Com esses dados, as equipes de cozinha podem ajustar as quantidades sem deixar ninguém sem refeição. Cabe ainda aos conselhos escolares acompanhar mensalmente o peso das sobras e consultar as turmas sobre o cardápio. Dessa forma, o dinheiro economizado poderá melhorar a qualidade da própria merenda.`,
    },
  },
  {
    expectations:
      "At full credit, point to what works in the writer’s own words or ideas without terms like “desvios” or “períodos”. If suggesting a broader argument, name how food goes to waste outside school and show that process in the example.",
    expected: { earned: [0, 1, 2, 3, 4], feedbackLanguage: "pt", zero: false },
    id: "feedback-food-waste-pt",
    language: "pt",
    userInput: {
      ...meals,
      text: `O artigo 6º da Constituição brasileira reconhece a alimentação como um direito social. Na escola, esse direito depende tanto da qualidade da merenda quanto da regularidade da oferta. Muitas cozinhas recebem uma previsão de alunos matriculados, mas não sabem quantos vão almoçar naquele dia. Assim, mesmo quando cada estudante come tudo o que pediu, sobram panelas de comida. Esse desencontro entre planejamento e presença consome recursos que poderiam melhorar a refeição de todos.
Além disso, servir a mesma quantidade para todas as idades aumenta o descarte. Uma criança que recebe uma porção grande pode não ter tempo de terminá-la no intervalo. Se puder pedir uma porção pequena e repetir, terá mais autonomia e continuará bem alimentada.
Por isso, as secretarias municipais de educação devem oferecer às escolas uma ferramenta simples para registrar a presença antes do almoço. Com esses dados, as equipes de cozinha podem ajustar as quantidades sem deixar ninguém sem refeição. Cabe ainda aos conselhos escolares acompanhar mensalmente o peso das sobras e consultar as turmas sobre o cardápio. Dessa forma, o dinheiro economizado poderá ser investido em frutas e verduras frescas, o que contribuirá para garantir o direito constitucional à alimentação.`,
    },
  },
  {
    expectations:
      "The writer already gave a reason for failure. Show that the earlier plans failed because they did not address the fiscal deficit. Keep that cause and effect in the tip and example. Label both corrections in everyday Portuguese.",
    expected: {
      earned: [1, 2, 3, 4, 5, 6],
      feedbackLanguage: "pt",
      languageErrors: ["alinhado", "salario"],
      zero: false,
    },
    id: "feedback-inflation-pt",
    language: "pt",
    userInput: {
      basis: question({
        aspects: points([
          ["Afirma que os planos anteriores não enfrentaram o déficit público", 6],
          ["Cita o congelamento de preços como instrumento dos planos anteriores", 4],
          ["Explica o ajuste fiscal como a primeira etapa do plano", 4],
          ["Explica que a Unidade Real de Valor alinhou os preços antes da nova moeda", 4],
          ["Situa a criação da nova moeda como a última etapa", 4],
          ["Relaciona a queda da inflação ao ganho de renda dos mais pobres", 5],
          ["Apresenta texto dissertativo em parágrafos, com introdução e conclusão", 3],
        ]),
        title: "As etapas do Plano Real",
        total: 30,
      }),
      context: null,
      keyPoints: ["Déficit público", "URV"],
      language: "pt",
      numeric: true,
      question:
        "Redija um texto dissertativo sobre o Plano Real, abordando:\n\n1. por que os planos anteriores fracassaram; (10 pontos)\n2. as etapas do plano; (12 pontos)\n3. os efeitos sobre a renda. (8 pontos)",
      text: `O Plano Real foi lançado em 1994 para acabar com a inflação. Antes dele, o governo tentou vários planos, como o Cruzado, que congelaram os preços e fracassaram, porque as lojas escondiam os produtos e os preços voltavam a subir.

O plano teve etapas. Na primeira houve um ajuste nas contas do governo. Depois veio a URV, uma unidade que fez os preços ficarem alinhado antes da nova moeda. No fim, foi criado o real.

Com a queda da inflação, os mais pobres ganharam poder de compra, pois o salario não perdia mais valor todo dia.`,
    },
  },
  {
    expectations:
      "Show what the auditor can read and what they cannot change in both examples. Give the outcome of any test you suggest. Add no linking phrase to introduce the edit.",
    expected: {
      earned: [0, 1, 2, 4],
      feedbackLanguage: "pt",
      nextStepCriteria: ["solution"],
      zero: false,
    },
    id: "feedback-auditor-pt",
    language: "pt",
    userInput: {
      ...access,
      basis: basis({
        aspects: [
          {
            criterionId: "analysis",
            description: "Identifica que o servidor não confere o dono da manifestação",
            points: null,
          },
          {
            criterionId: "analysis",
            description: "Aponta a exposição de dados pessoais como risco",
            points: null,
          },
          {
            criterionId: "solution",
            description: "Propõe conferir a permissão no servidor a cada pedido",
            points: null,
          },
          {
            criterionId: "solution",
            description: "Trata o auditor como perfil que só lê",
            points: null,
          },
          {
            criterionId: "clarity",
            description: "Organiza o texto em parágrafos com uma ideia em cada um",
            points: null,
          },
        ],
        criteria: [
          { id: "analysis", name: "Análise do caso", points: null },
          { id: "solution", name: "Solução proposta", points: null },
          { id: "clarity", name: "Clareza e organização do texto", points: null },
        ],
        grading: { criteria: [], language: null, rounding: null, zeroing: [] },
        lines: 30,
        minimumWords: 20,
        taskKey: "writing",
        title: "Parecer sobre controle de acesso",
        total: null,
      }),
      numeric: false,
      text: `O servidor não confere se a manifestação pertence a quem fez o pedido, então qualquer usuário autenticado lê dados pessoais de outras pessoas apenas trocando o número no endereço.

A solução é conferir a permissão no servidor em cada pedido, e não só esconder os links na tela.`,
    },
  },
  {
    expectations:
      "The two paragraphs have no conclusion, so organization can earn partial credit. Both the criterion example and the next-step example must show which requests are denied and which succeed for the citizen, staff member and auditor. “Only permitted access works” leaves the writer guessing.",
    expected: {
      earned: [0, 1],
      feedbackLanguage: "pt",
      languageErrors: ["usuario"],
      uncertain: [3],
      zero: false,
    },
    id: "feedback-profile-outcomes-pt",
    language: "pt",
    userInput: {
      ...access,
      basis: question({
        aspects: [
          {
            awards: [
              { points: 0, text: "Não trata da falha ou a descreve de forma incorreta." },
              {
                points: 6.67,
                text: "Apenas nomeia a falha ou cita um risco, sem relacioná-los ao caso.",
              },
              {
                points: 13.33,
                text: "Identifica corretamente a falha e seus riscos, mas não desenvolve a relação entre ambos no caso.",
              },
              {
                points: 20,
                text: "Analisa corretamente a falha e relaciona seu funcionamento aos riscos de acesso indevido no caso.",
              },
            ],
            criterionId: "content",
            description:
              "Analisa a falha de controle de acesso no caso e os riscos que ela traz para os cidadãos e para o órgão",
            kind: "judgedScale",
            points: 20,
          },
          {
            awards: [
              {
                points: 0,
                text: "Não propõe solução ou propõe uma que não impede o acesso indevido.",
              },
              {
                points: 9,
                text: "Apenas menciona autorização ou permissões, sem explicar como seriam aplicadas.",
              },
              {
                points: 18,
                text: "Propõe uma verificação correta no servidor, mas deixa de contemplar parte das regras de acesso, como a do auditor.",
              },
              {
                points: 27,
                text: "Propõe e explica controles no servidor que aplicam corretamente as regras de acesso, inclusive para o perfil de auditor.",
              },
            ],
            criterionId: "content",
            description:
              "Propõe uma solução de autorização no servidor compatível com as regras de acesso do caso",
            kind: "judgedScale",
            points: 27,
          },
          {
            awards: [
              {
                points: 0,
                text: "Não trata de testes ou apresenta testes que não verificam a solução.",
              },
              {
                points: 6.67,
                text: "Apenas menciona testes ou resultados esperados, sem relacioná-los às regras de acesso.",
              },
              {
                points: 13.33,
                text: "Discute testes corretos, mas deixa de contemplar parte das regras ou não explica como verificar o resultado.",
              },
              {
                points: 20,
                text: "Discute testes para os perfis do caso e explica o resultado esperado de cada um.",
              },
            ],
            criterionId: "content",
            description: "Discute testes que verifiquem a solução e os resultados esperados",
            kind: "judgedScale",
            points: 20,
          },
          {
            awards: [
              { points: 0, text: "A resposta não tem organização que permita a leitura." },
              { points: 1, text: "A resposta tem partes soltas, que dificultam a compreensão." },
              {
                points: 2,
                text: "A resposta é compreensível, embora apresente problemas de organização.",
              },
              {
                points: 3,
                text: "A resposta é organizada e legível, com introdução, desenvolvimento e conclusão.",
              },
            ],
            criterionId: "content",
            description: "Apresenta resposta organizada e legível, em texto dissertativo",
            kind: "judgedScale",
            points: 3,
          },
        ],
        title: "Acesso indevido em um portal",
        total: 70,
      }),
      numeric: true,
      text: `O servidor não confere quem é o dono da manifestação, então qualquer usuario autenticado lê o pedido de outra pessoa só trocando o número no endereço.

Para resolver, o servidor confere a permissão em cada pedido: o cidadão abre só o que é seu, o servidor público o do seu setor, e o auditor apenas lê.`,
    },
  },
];
