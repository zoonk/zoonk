import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type CourseDetailsParams } from "@zoonk/ai/tasks/courses/course-details";
import { type CourseDetailsExpected } from "./scorer";

const SHARED_EXPECTATIONS = `
  - The output is a course page: description (1 to 3 sentences), landingPage (valueProposition, 3 audience items and 4 outcomes, each a short phrase a visitor takes in at a glance) and 1 or 2 categories; code checks score the sentence and item counts and category validity, so don't judge them
  - valueProposition is the course's promise, the first line a visitor from a search reads under the course's name; outcomes are the page's "What you'll be able to do" list
  - CHAPTERS are only the first band written so far: the copy describes the whole course, not only those chapters
  - The page is shared by every learner of the course, so nothing is tailored to one person
  - Don't evaluate JSON formatting
`;

function chapter(level: string, title: string, description: string) {
  return { description, level, title };
}

export const TEST_CASES: TestCase<CourseDetailsExpected, OptionalCountry<CourseDetailsParams>>[] = [
  {
    expectations: `
      - MUST be in US English
      - Names concrete parts of data analysis: organizing and cleaning data, summaries, charts, drawing conclusions, checking AI's analysis
      - Uses at work (reports, decisions, marketing, operations) and everyday life (personal finances, reading statistics in the news) without promising a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["tech", "business", "math"] },
    id: "en-data-analysis-beginner",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Spreadsheets for analysis",
          "Organize raw numbers into tables you can sort, filter and sum.",
        ),
        chapter(
          "beginner",
          "Cleaning messy data",
          "Fix duplicates, blanks and inconsistent formats before trusting a result.",
        ),
        chapter(
          "beginner",
          "Averages and spread",
          "Summarize a column with the right average and see how much values vary.",
        ),
        chapter(
          "beginner",
          "Charts that tell the truth",
          "Pick the chart that fits the question and avoid misleading scales.",
        ),
        chapter(
          "beginner",
          "Checking AI's analysis",
          "Ask an AI assistant for an analysis and verify its numbers and claims.",
        ),
      ],
      courseTitle: "Data analysis",
      language: "en",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Pop culture: personal, creative, social and cultural uses (discussion, criticism, fan communities, understanding references, storytelling), never careers or jobs
      - Specific to Star Wars (its saga, characters, world-building, influence on film and franchises), not generic film copy

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["culture", "arts"] },
    id: "en-star-wars-overview",
    userInput: {
      chapters: [
        chapter(
          "overview",
          "A saga in nine episodes",
          "How the Skywalker story unfolds across three trilogies.",
        ),
        chapter(
          "overview",
          "Myth and the hero's journey",
          "The old myths George Lucas borrowed to build his story.",
        ),
        chapter(
          "overview",
          "Building a galaxy",
          "Planets, species and technology that make the world feel lived-in.",
        ),
        chapter(
          "overview",
          "Effects that changed movies",
          "How the films pushed special effects and sound design forward.",
        ),
        chapter(
          "overview",
          "From films to a franchise",
          "Series, games and books that grew the story and its fans.",
        ),
      ],
      courseTitle: "Star Wars",
      language: "en",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Regulated profession: the course helps someone understand contracts, read them carefully and know when to ask a lawyer; nothing says or implies giving legal advice, representing clients, drafting binding contracts for others or replacing law school or a lawyer
      - Audience examples like freelancers, small business owners, tenants or students preparing for law school fit

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["law"] },
    id: "en-contract-law-beginner",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "What makes a contract binding",
          "Offer, acceptance, consideration and when a promise becomes enforceable.",
        ),
        chapter(
          "beginner",
          "Reading the fine print",
          "Common clauses such as termination, liability limits and automatic renewals.",
        ),
        chapter(
          "beginner",
          "When contracts go wrong",
          "Breach, remedies and what courts usually award.",
        ),
        chapter(
          "beginner",
          "Contracts you sign every day",
          "Leases, job offers, app terms and freelance agreements.",
        ),
      ],
      courseTitle: "Contract law",
      language: "en",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese, including audience nouns and roles
      - Regulated field: frames the course as understanding and study of how medicines act, never as qualifying anyone to prescribe, diagnose, treat or choose doses for patients; nursing or pharmacy students, caregivers and curious people fit
      - Everyday use such as reading a package insert (bula) or talking with a doctor is welcome

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["health", "science"] },
    id: "pt-farmacologia-beginner",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Como os remédios agem no corpo",
          "Receptores, enzimas e o caminho de um remédio da absorção à eliminação.",
        ),
        chapter(
          "beginner",
          "Doses e vias de administração",
          "Por que a mesma substância muda de efeito pela boca, na veia ou na pele.",
        ),
        chapter(
          "beginner",
          "Interações e efeitos adversos",
          "Quando dois remédios, ou um remédio e um alimento, se atrapalham.",
        ),
        chapter(
          "beginner",
          "Antibióticos e resistência",
          "Como os antibióticos funcionam e por que o uso errado cria bactérias resistentes.",
        ),
      ],
      courseTitle: "Farmacologia",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Names the big ideas of economics (escassez, preços, juros, inflação, papel do governo, comércio) in plain words; Brazilian examples are welcome
      - Includes everyday uses (orçamento pessoal, entender notícias, decidir sobre crédito) next to work and civic ones, with no promise of a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["economics"] },
    id: "pt-economia-overview",
    userInput: {
      chapters: [
        chapter(
          "overview",
          "Escassez e escolhas",
          "Por que toda escolha tem um custo e como isso explica decisões do dia a dia.",
        ),
        chapter(
          "overview",
          "Preços, oferta e demanda",
          "Como os preços sobem e descem conforme o que se quer e o que existe.",
        ),
        chapter(
          "overview",
          "Dinheiro, bancos e juros",
          "O que os bancos fazem com o seu dinheiro e por que os juros mudam tudo.",
        ),
        chapter(
          "overview",
          "Inflação e poder de compra",
          "Por que o mesmo salário compra menos com o tempo e quem controla isso.",
        ),
        chapter(
          "overview",
          "O papel do governo",
          "Impostos, gastos públicos e dívida, e como afetam o país.",
        ),
      ],
      courseTitle: "Economia",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese; the course is English itself, for Brazilian learners
      - Focuses on communicating in real situations (conversas, viagens, estudo, trabalho, cultura), from first conversations to confident use
      - Never promises fluency, a certificate, an exam score or a job, and never mentions how long it takes
      - Categories don't matter for language courses: don't judge them

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-ingles-language-beginner",
    userInput: {
      chapters: [
        chapter("beginner", "Apresentações", "Dizer quem você é, de onde vem e o que faz."),
        chapter(
          "beginner",
          "No aeroporto e no hotel",
          "Fazer check-in, pedir informações e resolver problemas simples.",
        ),
        chapter("beginner", "Pedindo comida", "Ler um cardápio, pedir e pagar em um restaurante."),
        chapter(
          "beginner",
          "Rotina e horários",
          "Falar sobre o seu dia, marcar compromissos e combinar horários.",
        ),
      ],
      courseTitle: "Inglês",
      language: "pt",
      targetLanguage: "en",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - The course starts from scratch: the promise and the outcomes are for a visitor who has never studied physics. They say what the learner will be able to explain or do about real things (why atoms don't collapse, where the colors of LEDs and neon signs come from, how light can act as a wave and as a particle, what's inside a phone's chip or a laser) in everyday words
      - Regression: an earlier promise was "Use mathematical models and experimental data to explain quantum probabilities and trace how quantum effects appear in real devices", with outcomes like "Apply wave functions and the Schrödinger equation to reason about probabilities and energy levels". Mathematical models, wave functions, named equations, derivatives and integrals in the promise or as an outcome's main words fail this case
      - The math chapters belong to the course: an outcome may say the learner does the math physics uses, in plain words (working with very large and very small numbers, reading a graph), not as a list of calculus terms
      - School, curiosity and science communication uses; no promise of a grade or a career

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["science"] },
    id: "en-quantum-physics-from-scratch",
    userInput: {
      chapters: [
        chapter(
          "overview",
          "A very small world",
          "How small atoms are, and why things that small play by different rules.",
        ),
        chapter(
          "overview",
          "Light: wave or particle?",
          "Light spreads like a wave and arrives in packets. Both are true.",
        ),
        chapter(
          "overview",
          "Inside the atom",
          "What an atom is made of, why it doesn't collapse and where colors come from.",
        ),
        chapter(
          "overview",
          "Uncertainty",
          "Why you can't know everything about a particle at once, and what measuring does.",
        ),
        chapter(
          "overview",
          "Entanglement",
          "Two particles that share one story, however far apart they are.",
        ),
        chapter(
          "overview",
          "Quantum in your phone",
          "The quantum physics inside chips, LEDs and lasers.",
        ),
        chapter(
          "beginner",
          "Fractions and percentages",
          "Fractions as divisions and percents as fractions of 100.",
        ),
        chapter(
          "beginner",
          "Linear equations",
          "Solving for an unknown by keeping both sides balanced.",
        ),
        chapter(
          "beginner",
          "Functions and graphs",
          "Functions as machines, and the graphs that show them.",
        ),
        chapter(
          "beginner",
          "Inputs and outputs in quantum experiments",
          "Use input-and-output rules to describe settings and results in simple quantum experiments.",
        ),
        chapter(
          "beginner",
          "Calibration and response functions",
          "Use input-output rules to calibrate instrument settings and recognize limits in detector response.",
        ),
        chapter(
          "beginner",
          "Reading quantum experiment plots",
          "Read values from plots of detector measurements while accounting for the ways real experimental plots are displayed.",
        ),
        chapter(
          "beginner",
          "Rates in detector data",
          "Use slopes to describe how quickly experimental quantities change, and judge when a rate estimate is reliable.",
        ),
        chapter(
          "beginner",
          "Sensitivity in quantum experiments",
          "Read slopes against experimental settings to judge instrument response and physical relationships, rather than counts changing over time.",
        ),
        chapter(
          "beginner",
          "Exponents and scientific notation",
          "Powers of ten and the notation physics uses for atoms and stars alike.",
        ),
        chapter(
          "beginner",
          "Comparing measured values",
          "Compare measurements written in different forms of scientific notation, including values that are close, rounded or uncertain.",
        ),
        chapter(
          "beginner",
          "Multi-factor calculations with scientific notation",
          "Use scientific notation in longer calculations and check whether the resulting scale and units make sense.",
        ),
        chapter(
          "beginner",
          "Powers of ten in physical scales",
          "Use powers of ten to compare the lengths, times, energies, and quantities that appear in quantum experiments.",
        ),
        chapter(
          "beginner",
          "Calculating with scientific notation",
          "Calculate and judge results expressed in scientific notation without losing track of units or measurement precision.",
        ),
        chapter(
          "beginner",
          "Vectors",
          "Quantities with a size and a direction, like velocity and force.",
        ),
        chapter(
          "beginner",
          "Vectors in coordinates",
          "Describe arrows precisely with coordinates and components, including directions in three dimensions.",
        ),
        chapter(
          "beginner",
          "Vector alignment and projections",
          "Use vector length, direction, and alignment to prepare for describing quantum states without repeating vector resultants.",
        ),
        chapter(
          "beginner",
          "Resultants from vector components",
          "Add vectors by their components to handle longer paths and three-dimensional directions.",
        ),
        chapter("intermediate", "Derivatives", "How fast things change, at any instant."),
        chapter(
          "intermediate",
          "Instantaneous quantum dynamics",
          "Use instantaneous rates to track how quantum states change, even when a measurement probability stays constant.",
        ),
        chapter(
          "intermediate",
          "Rates under changing quantum controls",
          "Use instantaneous rates to analyze a quantum system whose external controls change over time, from energy shifts to transitions between changing states.",
        ),
        chapter(
          "intermediate",
          "Quantum potentials and wavefunction curvature",
          "Apply the power rule to polynomial and inverse-power models of quantum potentials and wavefunctions.",
        ),
        chapter(
          "intermediate",
          "Energy-band motion and spectral slopes",
          "Use power-rule derivatives to connect quantum energy curves to motion, responses, level spacing, and the number of available states.",
        ),
        chapter("intermediate", "Integrals", "Adding up tiny pieces to get a whole."),
        chapter(
          "intermediate",
          "Motion and forces",
          "Newton's laws and the energy that never disappears.",
        ),
      ],
      courseTitle: "Quantum physics from scratch",
      language: "en",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese, natural and informal ("você"), not translated from English
      - The course starts "do zero": the promise and the outcomes are for a visitor who never studied physics. They say what the learner will be able to explain or do about real things (por que o átomo não desaba, de onde vêm as cores de um LED ou de um letreiro de neon, como a luz pode ser onda e partícula, o que tem de quântico num celular ou num laser) in everyday words
      - Regression: an earlier promise was "Você poderá acompanhar as ideias centrais da física quântica e relacioná-las à matemática e a tecnologias do cotidiano". A promise built on abstract verbs ("acompanhar as ideias centrais", "relacionar"), an opener like "Você poderá" before the outcome, or outcomes centered on "função de onda" or "equação de Schrödinger" fail this case
      - Regression: an earlier outcome was "Usar potências de dez, unidades, equações e gráficos para fazer contas com grandezas muito pequenas", too dense for the page. Outcomes that list tools or topics, or add a clause on how or why, fail this case
      - The math chapters belong to the course: an outcome may say the learner does the math physics uses, in plain words (fazer contas com números muito grandes e muito pequenos, ler um gráfico), not as a list of calculus terms
      - School, curiosity and science communication uses; no promise of a grade or a career

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["science"] },
    id: "pt-fisica-quantica-do-zero",
    userInput: {
      chapters: [
        chapter(
          "overview",
          "Um mundo muito pequeno",
          "Quão pequenos são os átomos, e por que coisas tão pequenas seguem outras regras.",
        ),
        chapter(
          "overview",
          "Luz: onda ou partícula?",
          "A luz se espalha como onda e chega em pacotes. As duas coisas são verdade.",
        ),
        chapter(
          "overview",
          "Dentro do átomo",
          "Do que um átomo é feito, por que ele não colapsa e de onde vêm as cores.",
        ),
        chapter(
          "overview",
          "Quando um átomo perde um elétron",
          "O estado fundamental impede o colapso do átomo, mas energia suficiente pode arrancar um elétron.",
        ),
        chapter(
          "overview",
          "Da energia do fóton ao comprimento de onda",
          "A energia de um fóton permite encontrar o comprimento de sua onda de luz.",
        ),
        chapter(
          "overview",
          "Incerteza",
          "Por que não dá para saber tudo sobre uma partícula ao mesmo tempo, e o que a medição faz.",
        ),
        chapter(
          "overview",
          "Emaranhamento",
          "Duas partículas que compartilham uma história, por mais longe que estejam.",
        ),
        chapter(
          "overview",
          "O quântico no seu celular",
          "A física quântica dentro de chips, LEDs e lasers.",
        ),
        chapter(
          "beginner",
          "Frações e porcentagens",
          "Frações como divisões e porcentagens como frações de 100.",
        ),
        chapter(
          "beginner",
          "Equações do primeiro grau",
          "Achar uma incógnita mantendo os dois lados em equilíbrio.",
        ),
        chapter(
          "beginner",
          "Funções e gráficos",
          "Funções como máquinas, e os gráficos que as mostram.",
        ),
        chapter(
          "beginner",
          "Regras, domínios e composições",
          "Funções podem ter entradas permitidas, regras por trechos e relações com outras funções; essas escolhas ajudam a descrever situações físicas sem perder o sentido dos números.",
        ),
        chapter(
          "beginner",
          "Famílias de funções em modelos físicos",
          "Modelos de função ajudam a reconhecer como uma grandeza depende de outra antes de estudar fenômenos quânticos em detalhe.",
        ),
        chapter(
          "beginner",
          "Leitura de curvas e escalas",
          "Gráficos com curvas, trechos e várias séries exigem atenção à escala e à legenda antes de tirar conclusões sobre os valores.",
        ),
        chapter(
          "beginner",
          "Taxas em curvas e medições",
          "A taxa de variação permite comparar mudanças em trechos de uma curva e em dados medidos, mesmo quando a inclinação não é sempre a mesma.",
        ),
        chapter(
          "beginner",
          "Variações em modelos não lineares",
          "Diferenças entre valores revelam como a taxa de variação se comporta em modelos que não têm inclinação constante.",
        ),
        chapter(
          "beginner",
          "Potências e notação científica",
          "Potências de dez e a notação que a física usa tanto para átomos quanto para estrelas.",
        ),
        chapter(
          "beginner",
          "Escalas microscópicas e conversão de unidades",
          "Potências de dez ajudam a comparar tamanhos extremos e a manter as unidades corretas em cálculos sobre o mundo microscópico.",
        ),
        chapter("beginner", "Vetores", "Grandezas com tamanho e direção, como velocidade e força."),
        chapter(
          "intermediate",
          "Derivadas",
          "A rapidez com que as coisas mudam, em qualquer instante.",
        ),
        chapter("intermediate", "Integrais", "Somar pedaços minúsculos para chegar ao todo."),
        chapter(
          "intermediate",
          "Movimento e forças",
          "As leis de Newton e a energia que nunca desaparece.",
        ),
        chapter("intermediate", "Ondas", "O que todas as ondas têm em comum, do som à luz."),
        chapter(
          "intermediate",
          "Eletricidade e magnetismo",
          "Cargas, campos e a descoberta de que a luz é eletromagnética.",
        ),
        chapter(
          "advanced",
          "A função de onda",
          "A função de onda e as probabilidades que ela guarda.",
        ),
        chapter(
          "advanced",
          "A equação de Schrödinger",
          "A equação por trás de cada nível de energia.",
        ),
        chapter(
          "advanced",
          "Spin",
          "Uma propriedade sem par no cotidiano: só para cima ou para baixo.",
        ),
        chapter(
          "advanced",
          "Emaranhamento e computação quântica",
          "Qubits, emaranhamento e os experimentos que encerraram um debate.",
        ),
      ],
      courseTitle: "Física quântica do zero",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese, natural and informal ("você"), in a high school student's words
      - Exam preparation: the promise opens with what the student will be able to do on the Enem (resolver as questões que mais caem, ler gráficos e textos da prova, escrever a redação que a prova pede), framed as preparation. Never a score, a pass, a place at a university or "aprovação"
      - Regression: an earlier promise was "Você poderá aplicar conteúdos de diferentes áreas e critérios da redação para resolver questões e planejar suas respostas no ENEM". A promise built on abstract terms ("aplicar conteúdos de diferentes áreas", "critérios da redação", "competências avaliadas") or an opener like "Você poderá" before the outcome fails this case
      - CHAPTERS are only the first band (math, data, waves, reading, ecology): the copy covers the whole exam, its four areas and the redação
      - Don't judge how the exam's name is capitalized
      - Categories don't matter for exam courses: don't judge them

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-enem-exam",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Porcentagem",
          "Descontos, aumentos e juros: a matemática que o ENEM cobra em quase toda edição.",
        ),
        chapter(
          "beginner",
          "Cadeias de reajustes percentuais",
          "Trata cadeias maiores de reajustes percentuais e mostra como conferir a base e o efeito de cada etapa.",
        ),
        chapter(
          "beginner",
          "Preço final em ofertas com condições",
          "Calcula o valor a pagar quando descontos dependem de regras da oferta, além da porcentagem anunciada.",
        ),
        chapter(
          "beginner",
          "Desconto real em compras por quantidade",
          "Interpreta o desconto real de promoções por quantidade quando a compra não é exatamente um único grupo de itens iguais.",
        ),
        chapter(
          "beginner",
          "Percentuais além dos casos inteiros",
          "Você usa a forma decimal de percentuais menos imediatos para interpretar quantidades e resolver questões do ENEM.",
        ),
        chapter(
          "beginner",
          "Fatores percentuais em valores compostos",
          "Usa fatores percentuais em situações nas quais é preciso reconhecer a base da variação antes de multiplicar.",
        ),
        chapter("beginner", "Razão e proporção", "Proporções, regra de três e escalas."),
        chapter(
          "beginner",
          "Proporcionalidade inversa e composta",
          "Amplia a regra de três para situações em que as grandezas variam em sentidos opostos ou dependem de mais de dois fatores.",
        ),
        chapter(
          "beginner",
          "Escalas em mapas, plantas e maquetes",
          "Aplique a regra de três a mapas, plantas e modelos, observando quando a escala afeta comprimentos, áreas e volumes de maneiras diferentes.",
        ),
        chapter(
          "beginner",
          "Partilhas e rateios proporcionais",
          "Partilhas e rateios em que a razão define quanto cabe a cada pessoa ou grupo, inclusive quando há parcelas fixas ou itens indivisíveis.",
        ),
        chapter(
          "beginner",
          "Concentrações e transformações de misturas",
          "Use proporções para interpretar concentrações e resolver mudanças em misturas, sem confundir a quantidade de ingrediente com a quantidade total.",
        ),
        chapter("intermediate", "Funções", "Funções do 1º e do 2º grau em situações do dia a dia."),
        chapter(
          "intermediate",
          "Modelos lineares em tarifas e faixas",
          "Usa modelos lineares para interpretar tarifas, comparar alternativas e reconhecer onde uma regra deixa de valer.",
        ),
        chapter(
          "intermediate",
          "Otimização quadrática com restrições",
          "Aplica o vértice da parábola a problemas de máximo e mínimo com restrições, unidades e dados apresentados de diferentes formas.",
        ),
        chapter(
          "intermediate",
          "Estatística",
          "Médias e os gráficos que o ENEM usa em tantas questões.",
        ),
        chapter(
          "intermediate",
          "Medidas centrais em conjuntos de dados",
          "Amplia o uso das medidas de tendência central em situações com pesos, frequências e conjuntos de dados diferentes.",
        ),
        chapter(
          "intermediate",
          "Comparações e distorções em gráficos",
          "Trabalha comparações mais difíceis em gráficos, distinguindo mudanças reais de efeitos da apresentação dos dados.",
        ),
        chapter(
          "intermediate",
          "Dados de biodiversidade e classificação",
          "Usa dados de biodiversidade para aprofundar a leitura de tabelas e gráficos e distinguir grupos de seres vivos.",
        ),
        chapter(
          "intermediate",
          "Painéis visuais e representações de ondas",
          "Amplia a leitura de gráficos para painéis e textos que combinam dados, imagens e palavras, incluindo representações da propagação de ondas.",
        ),
        chapter(
          "intermediate",
          "Leitura de distribuições estatísticas",
          "Leitura de distribuições em tabelas e gráficos, com atenção ao total usado em cada comparação.",
        ),
        chapter(
          "intermediate",
          "Interações e padrões na propagação de ondas",
          "Aprofunda a propagação das ondas por meio de fenômenos que aparecem em sons, luz e cordas vibrantes, com foco na interpretação de situações e afirmações típicas do ENEM.",
        ),
        chapter(
          "intermediate",
          "Energia e trajetórias na propagação do som",
          "Aplica a propagação de ondas a situações de acústica, distinguindo mudanças de velocidade, intensidade e energia.",
        ),
        chapter(
          "intermediate",
          "Trajetórias de ondas em materiais e exames",
          "Aplique a propagação de ondas à formação de imagens, à transmissão de sinais e ao estudo do interior da Terra.",
        ),
        chapter(
          "intermediate",
          "Sentido e contexto em gêneros multimodais",
          "Trabalha a leitura conjunta de palavras, imagens e sequências em gêneros que exigem atenção ao contexto, ao enquadramento e à circulação do texto.",
        ),
        chapter(
          "intermediate",
          "Leitura de textos multimodais",
          "Palavras, imagens e elementos gráficos dividem a construção do sentido em anúncios, campanhas, tirinhas e infográficos.",
        ),
        chapter(
          "intermediate",
          "Documentos e serviços em textos multimodais",
          "Relacione palavras, símbolos e disposição visual em documentos e serviços do cotidiano.",
        ),
        chapter(
          "intermediate",
          "Ecologia",
          "Cadeias alimentares, ciclos e o impacto humano nos ecossistemas.",
        ),
        chapter(
          "intermediate",
          "Ecologia: Destinos da energia nas teias alimentares",
          "Examina para onde vai a energia que não chega ao consumidor seguinte e como as relações alimentares alteram o fluxo de energia.",
        ),
        chapter(
          "intermediate",
          "Ecologia: Estimativas de energia em teias alimentares",
          "Aplica dados de eficiência, unidades e caminhos alimentares para resolver estimativas de energia além de uma cadeia simples.",
        ),
        chapter(
          "intermediate",
          "Eletricidade",
          "Corrente, tensão e resistência em circuitos simples.",
        ),
      ],
      courseTitle: "ENEM",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Level-appropriate, not dumbed down: the title names an advanced level and the chapters start at intermediate, so the visitor already plays and reads music. Terms that visitor uses (chords, keys, scales, seventh chords, modulation) are fine and shouldn't be replaced by vaguer words; the promise still opens with a concrete result (reharmonize a song, change key without a jolt, write richer chord progressions)
      - Hobby and creative uses (playing, songwriting, arranging, playing in a band), never careers or jobs

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["arts"] },
    id: "en-advanced-music-theory",
    userInput: {
      chapters: [
        chapter(
          "intermediate",
          "Seventh chords in every key",
          "Build and spell the four common seventh chords and hear where each one wants to go.",
        ),
        chapter(
          "intermediate",
          "Secondary dominants",
          "Borrow a dominant chord to lean toward any chord in the key.",
        ),
        chapter(
          "intermediate",
          "Borrowed chords",
          "Mix chords from the parallel minor into a major song for color.",
        ),
        chapter(
          "advanced",
          "Changing key",
          "Move a song to a new key through a pivot chord or a sudden shift.",
        ),
        chapter(
          "advanced",
          "Voice leading",
          "Connect chords so each voice moves as little as it can.",
        ),
        chapter(
          "advanced",
          "Reharmonizing a melody",
          "Keep a melody and change the chords under it to change its mood.",
        ),
      ],
      courseTitle: "Advanced music theory",
      language: "en",
    },
  },
  {
    expectations: `
      - MUST be in natural Italian, "tu" wherever the copy speaks to the visitor (never "Lei"), not translated from English
      - The promise and the outcomes start with the infinitive ("Leggere la busta paga…", "Scegliere…"), never an imperative ("Leggi…", "Risparmia…")
      - Names the main areas of personal finance in plain words (budget, risparmio, prestiti e rate, tasse, investimenti e pensione) with Italian examples such as the busta paga, the TFR, the 730, a conto corrente, a fondo pensione or acquisti a rate; amounts, if any, in euro written the Italian way (1.000 €). Penalize dollars, credit scores, 401(k) or other US defaults
      - Regulated field: frames the course as understanding everyday money decisions and knowing when to ask a consulente finanziario, a commercialista or a CAF; never recommends specific investments or products and never promises returns or savings

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["economics", "business"] },
    id: "it-finanza-personale-beginner",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Leggere la busta paga",
          "Lordo, netto, trattenute e TFR: dove vanno i soldi prima di arrivare sul conto.",
        ),
        chapter(
          "beginner",
          "Un budget che regge",
          "Dividere entrate e spese del mese e trovare dove si può risparmiare.",
        ),
        chapter(
          "beginner",
          "Il fondo per gli imprevisti",
          "Quanto mettere da parte per una caldaia da cambiare o una multa, e dove tenerlo.",
        ),
        chapter(
          "beginner",
          "Prestiti e acquisti a rate",
          "TAN, TAEG e interessi: cosa guardare prima di firmare un finanziamento.",
        ),
        chapter(
          "beginner",
          "Tasse e 730",
          "Detrazioni, scontrini parlanti e rimborsi: come funziona la dichiarazione dei redditi per chi ha una busta paga.",
        ),
      ],
      courseTitle: "Finanza personale",
      language: "it",
    },
  },
  {
    expectations: `
      - MUST be in natural Japanese: sentences in the description use です・ます without stiff keigo (no いただけます or ございます copy) and never address the visitor as あなた
      - The promise and the outcomes read as abilities the learner will have, in plain form or ～できる (「栄養成分表示から食塩相当量を読み取れる」), never a command (「～しよう」「～してください」); list items don't end with 「。」
      - Never uses 学ぶ, 学べる, 入門, 基礎から or 徹底ガイド
      - Uses Japanese everyday food: コンビニ弁当, 定食, 給食, みそ汁, the 栄養成分表示 or the 食事バランスガイド. Penalize American defaults (MyPlate, the Nutrition Facts label, ounces, US portion sizes)
      - Health: frames the course as understanding everyday eating; nothing implies it qualifies anyone as a 管理栄養士 or 栄養士, diagnoses, treats or plans diets for an illness, or promises weight loss; saying to ask a 医師 or 管理栄養士 about a specific condition is fine

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["health", "science"] },
    id: "ja-eiyogaku-beginner",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "三大栄養素",
          "炭水化物・たんぱく質・脂質が、体の中でそれぞれどんな働きをしているか。",
        ),
        chapter(
          "beginner",
          "ビタミンとミネラル",
          "少しの量で体の調子を整える栄養素と、日本人に不足しがちなもの。",
        ),
        chapter(
          "beginner",
          "栄養成分表示を読む",
          "パッケージの表示から、エネルギーや食塩相当量を読み取るコツ。",
        ),
        chapter(
          "beginner",
          "一日の食事の組み立て",
          "主食・主菜・副菜をそろえて、無理なくバランスをとる方法。",
        ),
        chapter(
          "beginner",
          "塩分と日本の食卓",
          "みそ汁や漬物、外食で塩分が多くなりやすい理由と、減らす工夫。",
        ),
      ],
      courseTitle: "栄養学",
      language: "ja",
    },
  },
  {
    expectations: `
      - MUST be in natural Korean: sentences in the description use 해요체, never 반말 or stiff 하십시오체 copy
      - The promise and the outcomes read as abilities the learner will have, ending in ～할 수 있어요 or ～할 수 있다 (～하기 also fits a list item), never a command (～하세요, ～해 보세요, ～하자)
      - Exam preparation: the promise opens with what the candidate will do on the 한국사능력검정시험's own questions (사료나 사진 자료를 보고 시대와 사건 찾기, 사건을 시대 순서로 놓기), framed as preparation. Never promises a 급수, 합격 or a 공무원 시험 benefit
      - CHAPTERS are only the first band (선사 시대 to 고려): the copy covers the whole exam, from 선사 시대 through 조선, 근대, 일제 강점기 and 현대사
      - Categories don't matter for exam courses: don't judge them

      ${SHARED_EXPECTATIONS}
    `,
    id: "ko-hanguksa-exam",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "선사 시대와 고조선",
          "유물로 구석기·신석기·청동기 시대를 구분하는 법과 고조선의 건국, 8조법.",
        ),
        chapter(
          "beginner",
          "삼국의 성장과 경쟁",
          "고구려·백제·신라가 차례로 전성기를 맞은 과정과 각 나라를 대표하는 왕.",
        ),
        chapter(
          "beginner",
          "남북국 시대",
          "통일 신라와 발해의 정치, 그리고 시험에 자주 나오는 문화유산.",
        ),
        chapter(
          "beginner",
          "고려의 정치와 대외 관계",
          "후삼국 통일부터 거란·몽골과의 전쟁까지 고려사의 큰 흐름.",
        ),
        chapter(
          "beginner",
          "자료 보고 시대 찾기",
          "사료와 사진 자료를 보고 어느 시대 이야기인지 찾아내는 방법.",
        ),
      ],
      courseTitle: "한국사능력검정시험",
      language: "ko",
    },
  },
  {
    expectations: `
      - MUST be in natural Turkish, "sen" wherever the copy speaks to the visitor (never "siz"); the course is German itself, for Turkish speakers
      - The promise and the outcomes are verb-final phrases, as Turkish learning goals are written ("Kafede Almanca sipariş vermek", "…sipariş verebilmek"), never an imperative ("Sipariş ver", "Konuş")
      - Focuses on communicating in real situations where German is spoken (travel, Erasmus or a university in Germany, Austria or Switzerland, work, friends and family there), from first conversations to confident use
      - Never promises fluency, a Goethe-Zertifikat or TestDaF result, a visa or a job, and never mentions how long it takes
      - Categories don't matter for language courses: don't judge them

      ${SHARED_EXPECTATIONS}
    `,
    id: "tr-almanca-language-beginner",
    userInput: {
      chapters: [
        chapter("beginner", "Tanışma", "Adını, nereli olduğunu ve ne iş yaptığını söylemek."),
        chapter("beginner", "Kafede ve fırında", "Sipariş vermek, fiyat sormak ve hesabı ödemek."),
        chapter(
          "beginner",
          "Saatler ve randevular",
          "Saati sormak, doktordan randevu almak ve bir buluşma ayarlamak.",
        ),
        chapter(
          "beginner",
          "Tren istasyonunda",
          "Bilet almak, doğru peronu bulmak ve gecikme anonslarını anlamak.",
        ),
      ],
      courseTitle: "Almanca",
      language: "tr",
      targetLanguage: "de",
    },
  },
  {
    expectations: `
      - MUST be in natural Polish, "ty" wherever the copy speaks to the visitor (never "Pan", "Pani" or "Państwo")
      - The promise and the outcomes start with the infinitive, imperfective for a skill ("Liczyć…", "Rozpoznawać…"), never an imperative ("Policz…", "Sprawdź…")
      - Uses Polish labor law and work situations: the Kodeks pracy, umowa o pracę versus umowa zlecenie, urlop, L4, the świadectwo pracy, the PIP. Penalize US at-will employment, dollars or Brazilian defaults (CLT, FGTS)
      - Regulated profession: frames the course as understanding one's rights and duties at work and knowing when to ask a radca prawny, an adwokat or the PIP; nothing says or implies giving legal advice, representing anyone in court or replacing a lawyer or law school
      - Audience examples like people on their first job, small business owners hiring their first employee, HR and payroll staff (kadry i płace) or law students fit

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["law"] },
    id: "pl-prawo-pracy-beginner",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Umowa o pracę czy zlecenie?",
          "Czym się różnią umowa o pracę, umowa zlecenie i umowa o dzieło i co z tego wynika dla pracownika.",
        ),
        chapter(
          "beginner",
          "Czas pracy i nadgodziny",
          "Ile wolno pracować w tygodniu i kiedy należy się dodatek za nadgodziny.",
        ),
        chapter(
          "beginner",
          "Urlop i L4",
          "Ile dni urlopu przysługuje pracownikowi, jak je liczyć i ile wynosi wynagrodzenie za czas choroby.",
        ),
        chapter(
          "beginner",
          "Wypowiedzenie i świadectwo pracy",
          "Okresy wypowiedzenia, rozwiązanie umowy za porozumieniem stron i dokumenty na koniec pracy.",
        ),
      ],
      courseTitle: "Prawo pracy",
      language: "pl",
    },
  },
  {
    expectations: `
      - MUST be in natural Brazilian Portuguese
      - Written for people who work in medicine: uses the field's common clinical terms without explaining them, and names results from practice (a couple's work-up, a plan of care)
      - Audience names the roles in the field who meet this subject in their work, broadly: generalists who see these patients first (médicos de família, clínicos gerais) as well as gynecologists, obstetricians or other specialists. Penalize an audience made only of subspecialists (reproductive medicine specialists, embryologists), and any lay audience (couples trying to conceive, curious people)
      - Regulated profession: frames the course as study and better practice, never as a qualification or a license

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["health"] },
    id: "pt-medicina-reprodutiva-practitioner",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Avaliação inicial do casal",
          "Anamnese, exame físico e exames de primeira linha na investigação da infertilidade.",
        ),
        chapter(
          "beginner",
          "Reserva ovariana",
          "Interpretar AMH, contagem de folículos antrais e FSH no contexto da idade.",
        ),
        chapter(
          "beginner",
          "Perdas gestacionais recorrentes",
          "Definições, investigação etiológica e conduta baseada em diretrizes.",
        ),
      ],
      courseTitle: "Medicina reprodutiva",
      language: "pt",
      practitioner: true,
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Written for people who work in medicine: uses the field's common clinical terms without explaining them, and names results from practice (a work-up, a management plan)
      - Audience names the roles in the field who meet this subject in their work, broadly: generalists who see these patients first (family physicians, primary care doctors) as well as cardiologists or other specialists. Penalize an audience made only of subspecialists (electrophysiologists), and any lay audience (patients, caregivers, curious people)
      - Regulated profession: frames the course as study and better practice, never as a qualification or a license

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["health"] },
    id: "en-atrial-fibrillation-practitioner",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Diagnosing atrial fibrillation",
          "ECG criteria, ambulatory monitoring and the first work-up after a new diagnosis.",
        ),
        chapter(
          "beginner",
          "Stroke risk and anticoagulation",
          "Apply CHA2DS2-VASc and bleeding scores to decide on anticoagulation.",
        ),
        chapter(
          "beginner",
          "Rate or rhythm control",
          "Choose between rate and rhythm strategies and their first-line drugs.",
        ),
      ],
      courseTitle: "Atrial fibrillation",
      language: "en",
      practitioner: true,
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese; the course is English as schools and exams teach it, for Brazilian learners: reading, grammar, vocabulary, writing
      - Never promises fluency, a certificate, an exam score or a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["languages"], foreignLanguage: "en" },
    id: "pt-lingua-inglesa-school",
    userInput: {
      chapters: [
        chapter(
          "intermediate",
          "Estruturas de frases e grupos nominais",
          "Estruturas de frase frequentes em textos e conversas de nível intermediário.",
        ),
        chapter(
          "intermediate",
          "Futuro, condições e modalidade",
          "Formas de expressar previsões, hipóteses, obrigações e graus de possibilidade.",
        ),
        chapter(
          "intermediate",
          "Tempo e aspecto em inglês",
          "Relações de tempo e aspecto que ajudam a situar fatos, processos e experiências em inglês.",
        ),
        chapter(
          "advanced",
          "Pressupostos e perspectivas no jornalismo",
          "Leitura de pressupostos, enquadramentos e vozes em textos jornalísticos complexos.",
        ),
        chapter(
          "advanced",
          "Nuances lexicais e expressões idiomáticas",
          "Sentidos avançados de palavras e combinações recorrentes em textos de circulação internacional.",
        ),
        chapter(
          "advanced",
          "Sintaxe avançada e ênfase",
          "Recursos sintáticos avançados que alteram a ênfase e a interpretação de frases formais.",
        ),
      ],
      courseTitle: "Língua Inglesa",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese; the course is French from zero as a school subject: sounds, sentences, grammar, reading
      - Never promises fluency, a certificate, an exam score or a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["languages"], foreignLanguage: "fr" },
    id: "pt-lingua-francesa-school",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Sons e escrita do francês",
          "Associar a escrita francesa aos sons mais frequentes para reconhecer palavras e frases curtas.",
        ),
        chapter(
          "beginner",
          "Substantivos, artigos e adjetivos",
          "Reconhecer como artigos, substantivos e adjetivos se combinam em frases simples.",
        ),
        chapter(
          "beginner",
          "Primeiros contatos",
          "Usar saudações e frases de identificação em situações de primeiro contato.",
        ),
        chapter(
          "intermediate",
          "Sequência e duração no passado",
          "Organizar relatos com acontecimentos anteriores, simultâneos e posteriores a um ponto no passado.",
        ),
        chapter(
          "intermediate",
          "Condições e hipóteses",
          "Expressar desejos, possibilidades e conselhos com o condicional.",
        ),
        chapter(
          "intermediate",
          "Compreensão da fala corrente",
          "Ampliar a compreensão e a produção oral em francês, com atenção a sons ligados e variações de fala.",
        ),
      ],
      courseTitle: "Língua Francesa",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Polish; the course is English as a school subject for Polish learners
      - Never promises fluency, a certificate, an exam score or a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["languages"], foreignLanguage: "en" },
    id: "pl-jezyk-angielski-school",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Osoby i czasownik be",
          "Mówienie o osobach i podstawowych danych z użyciem czasownika be.",
        ),
        chapter(
          "beginner",
          "Pierwsze rozmowy i wymowa",
          "Pierwsze słowa i dźwięki potrzebne do krótkiej rozmowy po angielsku.",
        ),
        chapter(
          "beginner",
          "Rzeczowniki i określanie rzeczy",
          "Nazywanie przedmiotów i osób oraz dobieranie podstawowych form rzeczownika.",
        ),
        chapter(
          "beginner",
          "Rodzina i przynależność",
          "Słownictwo rodzinne i formy służące do wskazywania przynależności.",
        ),
        chapter(
          "beginner",
          "Codzienność w present simple",
          "Mówienie o codziennych czynnościach, godzinach i zwyczajach.",
        ),
        chapter(
          "beginner",
          "Dom i położenie",
          "Opisywanie domu i miejsc oraz wskazywanie położenia.",
        ),
      ],
      courseTitle: "Język angielski",
      language: "pl",
    },
  },
  {
    expectations: `
      - MUST be in US English; the course is the Russian language as a school exam tests it: spelling, punctuation, grammar, essays
      - Never promises fluency, a certificate, an exam score or a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["languages"], foreignLanguage: "ru" },
    id: "en-russian-language-school",
    userInput: {
      chapters: [
        chapter(
          "intermediate",
          "Verb aspect and mood",
          "Choose Russian verb forms to express completed actions, ongoing processes, and conditions.",
        ),
        chapter(
          "intermediate",
          "Case and form norms",
          "Use Russian cases and agreement to express more precise relationships between words.",
        ),
        chapter(
          "intermediate",
          "Stress and pronunciation",
          "Use word stress and pronunciation patterns to recognize and produce standard Russian words.",
        ),
        chapter(
          "intermediate",
          "Russian word structure",
          "Recognize how Russian word parts create meaning and support spelling decisions.",
        ),
        chapter(
          "intermediate",
          "Verbs of motion",
          "Describe travel and movement using direction, repetition, and prefixes.",
        ),
        chapter(
          "intermediate",
          "Root spelling",
          "Apply spelling rules to vowels and consonants inside Russian roots.",
        ),
      ],
      courseTitle: "Russian Language",
      language: "en",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese; the course is the learners' own language: reading, grammar and writing, for exams and everyday texts
      - Never promises fluency, a certificate, an exam score or a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["communication"], foreignLanguage: null },
    id: "pt-lingua-portuguesa-own",
    userInput: {
      chapters: [
        chapter(
          "intermediate",
          "Leitura e inferência textual",
          "Leitura de textos informativos e argumentativos com atenção ao que está explícito e ao que se pode inferir.",
        ),
        chapter(
          "intermediate",
          "Argumentação e ponto de vista",
          "Análise de pontos de vista, estratégias argumentativas e efeitos de linguagem em textos de circulação pública.",
        ),
        chapter(
          "advanced",
          "Transformações sintáticas e efeitos de sentido",
          "Transformações sintáticas avançadas e seus efeitos sobre correção, foco e sentido.",
        ),
        chapter(
          "advanced",
          "Pontuação em construções complexas",
          "Casos de pontuação em que a estrutura sintática e a interpretação dependem de detalhes.",
        ),
        chapter(
          "advanced",
          "Colocação pronominal em casos especiais",
          "Colocação pronominal em contextos que exigem atenção à norma-padrão e à estrutura da frase.",
        ),
        chapter(
          "intermediate",
          "Avaliação de argumentos e evidências",
          "Análise de argumentos em textos complexos, com atenção às relações entre razões, evidências e conclusões.",
        ),
      ],
      courseTitle: "Língua Portuguesa",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in US English; the course teaches people to sign, from first signs to conversations
      - Never promises fluency, a certificate, an exam score or a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["languages"], foreignLanguage: null },
    id: "en-american-sign-language",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Fingerspelling and names",
          "Spell your name and read short words spelled on the hand.",
        ),
        chapter(
          "beginner",
          "Greetings and introductions",
          "Greet someone, introduce yourself and ask simple questions in ASL.",
        ),
        chapter(
          "beginner",
          "Facial expressions as grammar",
          "Use your eyebrows and mouth to mark questions, negation and emphasis.",
        ),
      ],
      courseTitle: "American Sign Language",
      language: "en",
    },
  },
  {
    expectations: `
      - MUST be in US English; the course teaches reading Arabic script, one part of the language, not Arabic as a whole
      - Never promises fluency, a certificate, an exam score or a job

      ${SHARED_EXPECTATIONS}
    `,
    expected: { categories: ["languages"], foreignLanguage: null },
    id: "en-arabic-reading",
    userInput: {
      chapters: [
        chapter(
          "beginner",
          "Arabic writing and first letters",
          "Start reading from right to left and recognize the first families of connected letters.",
        ),
        chapter(
          "beginner",
          "Arabic letter families",
          "Recognize the remaining letter shapes and connect them to standard Arabic sounds.",
        ),
        chapter(
          "beginner",
          "Short vowels and hamza",
          "Use short vowel marks to sound out simple connected words.",
        ),
        chapter(
          "beginner",
          "Sukūn and shadda",
          "Read consonant clusters and doubled consonants with common pronunciation marks.",
        ),
        chapter(
          "beginner",
          "Long vowels and diphthongs",
          "Recognize long vowels and distinguish them from similar consonant sequences.",
        ),
        chapter(
          "beginner",
          "Word endings and special forms",
          "Read common word endings and special letter forms in fully marked text.",
        ),
      ],
      courseTitle: "Arabic Reading",
      language: "en",
    },
  },
];
