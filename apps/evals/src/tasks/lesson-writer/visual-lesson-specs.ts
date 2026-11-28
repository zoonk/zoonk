import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

export const VISUAL_LESSON_SPECS = {
  "en-church-doorways-beginner": {
    canDo: "Tell Romanesque, Gothic and Baroque church doorways apart by how they look",
    description: "Spot the shapes that give away when a church doorway was built.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Tell the story of the builders in Paris around 1160 who pointed their arches: the weight went down thin columns, so churches could grow taller and lighter. Don't name the style yet.",
        kind: "hook",
        skills: [],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Three styles of church doorway: Romanesque (round arch, thick walls, small openings), Gothic (pointed arch, thin columns, tall) and Baroque (twisting columns, curves and rich decoration). The arch's shape is the first thing to look at.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Show three doorways, one of each style, and ask which one is Gothic. Tempting wrong answer: the Baroque one, because it is the most decorated.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Ana visits a church in Lisbon whose doorway has a round arch set in thick walls. Ask which style it most likely is (Romanesque) and why. Tempting wrong answer: Gothic, because the church is old.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description:
          "Romanesque doorways have round arches, Gothic ones pointed arches and Baroque ones twisting columns and curves.",
        example: "A pointed arch over thin columns means Gothic.",
        hard: false,
        name: "Recognize church doorway styles",
        topic: "Architecture styles",
        useCase: "Telling how old a church is on a trip.",
      },
    ],
    title: "Reading a church doorway",
  },
  "en-compound-interest-beginner": {
    canDo: "Work out how a balance grows with compound interest",
    description: "See why interest on interest makes savings grow faster each year.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Guess first: $1,000 earns 10% a year and the interest stays in. After 3 years, is the balance $1,300, $1,331 or $1,030? Reveal $1,331 at once.",
        kind: "hook",
        skills: [],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Compound interest: each year's interest is added to the balance, so next year's 10% is taken on more money. Year 1 adds $100, year 2 adds $110, year 3 adds $121.",
        kind: "explanation",
        skills: [0],
        visual:
          "A curve of the balance growing year by year: $1,000 at the start, $1,100, $1,210 and $1,331 after 3 years.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "Kai saves $2,000 at 5% a year with interest kept in. Ask for the balance after 2 years: $2,205. Tempting wrong answer: $2,200 (5% of $2,000 twice).",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Simple interest pays 10% of the first $1,000 every year: $1,300 after 3 years, against $1,331 with compound interest. Show both balances side by side.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Lena compares two accounts for $1,500 over 2 years at 4%: simple or compound. Ask how much more the compound one pays: $2.40. Tempting wrong answer: $0.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description: "With compound interest, each year's interest earns interest the next year.",
        example: "$1,000 at 10% becomes $1,100, then $1,210, then $1,331.",
        hard: true,
        name: "Calculate a balance with compound interest",
        topic: "Compound interest",
        useCase: "Comparing savings accounts and loans.",
      },
    ],
    title: "Compound interest",
  },
  "en-flower-parts-numbered": {
    canDo: "Find the parts of a flower that make seeds",
    description: "Find where a flower makes its seeds, and which parts help.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Every apple, bean and grain of rice started inside a flower: open with the fact that the fruit you eat grew from one small part at a flower's base.",
        kind: "hook",
        skills: [],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "The flower's parts for seeds: stamens make pollen; the stigma on top of the pistil catches it; the ovary at the pistil's base holds the ovules that become seeds, and it grows into the fruit. Petals only attract insects.",
        kind: "explanation",
        skills: [0],
        visual:
          "A flower cut in half lengthwise, with the petals, stamens, stigma and ovary labeled.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "Show a flower cut in half with its petal, stamen, stigma and ovary numbered, and ask which number is the ovary. Tempting wrong answer: the stigma, at the top of the same stalk.",
        kind: "check",
        skills: [0],
        visual:
          "A flower cut in half lengthwise, with the petal, stamen, stigma and ovary numbered.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "Leo cuts a young pea pod open and finds tiny peas in a row. Ask which part of the flower the pod grew from (the ovary) and what the peas were (the ovules). Tempting wrong answer: the petals.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description:
          "Stamens make pollen, the stigma catches it and the ovary at the pistil's base holds the ovules that become seeds.",
        example: "A pea pod is a ripe ovary, and the peas inside were its ovules.",
        hard: false,
        name: "Name the flower parts that make seeds",
        topic: "Flowers and seeds",
        useCase: "Knowing where fruit comes from in a garden.",
      },
    ],
    title: "Where seeds come from",
  },
  "en-laundry-care-labels-beginner": {
    canDo: "Read a clothing care tag and wash and dry the piece without ruining it",
    description:
      "See what a care tag's washing and drying words mean, so a sweater doesn't shrink.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Guess first: a wool sweater's tag says 'Hand wash cold'. If you machine wash it in hot water, what most likely happens? Right answer: it shrinks and gets stiff. Tempting wrong answer: nothing, the tag is only a suggestion.",
        kind: "hook",
        skills: [],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "A care tag says how to wash and dry a piece without damaging it. 'Cold' means water up to about 86 °F; heat and rubbing shrink wool. 'Tumble dry low' allows the dryer on low heat, while 'Lay flat to dry' means no dryer at all: tumbling shrinks the piece and hanging it wet stretches it.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "The picture shows a sweater's care tag reading 'HAND WASH COLD. LAY FLAT TO DRY.' Ask what the tag says. Tempting wrong answer: 'Tumble dry low' (taking low heat as safe for any piece).",
        kind: "check",
        skills: [0],
        visual:
          "A wool sweater on a bed, its sewn-in care tag turned out and reading 'HAND WASH COLD. LAY FLAT TO DRY.'",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "Leo's new cotton hoodie has a tag that says 'Machine wash cold. Tumble dry low.' He wants to dry it with his towels on high heat. Ask what he should do (dry it on low, separately if the towels need high heat). Tempting wrong answer: high heat is fine because the tag allows the dryer.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description:
          "A care tag's words set the water temperature and whether the piece may go in the dryer and at what heat.",
        example: "A tag saying 'Lay flat to dry' means no dryer, not even on low.",
        hard: false,
        name: "Read clothing care tags",
        topic: "Laundry basics",
        useCase: "Washing a new sweater without shrinking it.",
      },
    ],
    title: "Reading a care tag",
  },
  "en-position-time-plot-beginner": {
    canDo: "Read how far and how fast something moved from a position-time graph",
    description: "Read distance and speed off a graph of positions measured over time.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Maya times her bike ride with a friend's stopwatch, calling out her distance from the gate at a few moments. Afterwards she wonders whether she slowed down. How can the numbers tell?",
        kind: "hook",
        skills: [],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "A position-time graph puts time across and distance from the start up. Maya's readings: 0 m at 0 s, 10 m at 2 s, 25 m at 5 s and 40 m at 10 s. The steeper the line, the faster she went.",
        kind: "explanation",
        skills: [0],
        visual:
          "Maya's distance from the gate against time, through her four readings: 0 m at 0 s, 10 m at 2 s, 25 m at 5 s, 40 m at 10 s, spaced to scale on the time axis.",
        visualKind: "chart",
      },
      {
        activityTemplate: null,
        brief:
          "On the same graph, ask how far Maya rode between 5 s and 10 s: 15 m. Tempting wrong answer: 40 m, her distance from the gate at 10 s.",
        kind: "check",
        skills: [0],
        visual: "The same graph of Maya's ride.",
        visualKind: "chart",
      },
      {
        activityTemplate: null,
        brief:
          "Speed is distance over time: 25 m in the first 5 s is 5 m/s, and 15 m in the next 5 s is 3 m/s. The flatter part of the line is the slower part.",
        kind: "explanation",
        skills: [1],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Show a runner's graph: 0 m at 0 s, 30 m at 4 s, 40 m at 9 s. Ask in which part the runner was faster (the first 4 s, 7.5 m/s against 2 m/s). Tempting wrong answer: the second part, because it lasts longer and ends higher.",
        kind: "application",
        skills: [1],
        visual:
          "The runner's distance against time through 0 m at 0 s, 30 m at 4 s and 40 m at 9 s.",
        visualKind: "chart",
      },
    ],
    skills: [
      {
        description: "A position-time graph shows where something is at each moment.",
        example: "At 5 s Maya is 25 m from the gate.",
        hard: false,
        name: "Read a position-time graph",
        topic: "Motion graphs",
        useCase: "Checking a run or a ride from timed readings.",
      },
      {
        description: "The steeper the line, the higher the speed: distance over time in each part.",
        example: "15 m in 5 s is 3 m/s.",
        hard: true,
        name: "Find speed from a slope",
        topic: "Motion graphs",
        useCase: "Telling where something sped up or slowed down.",
      },
    ],
    title: "Reading a position-time graph",
  },
  "pt-graficos-de-barras-beginner": {
    canDo: "Criar um gráfico de barras com categorias legíveis",
    description:
      "Mostra como transformar contagens por categoria em barras fáceis de comparar, sem trocar valores ou apertar os nomes.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Otávio contou pedidos em Teresina: retirada 3, entrega 6 e balcão 4. Mostre três desenhos com faixas para essas opções, sempre nessa ordem: comprimentos 3–4–6, 3–6–4 e 6–3–4; pergunte qual representa a contagem, revele que é o segundo.",
        kind: "hook",
        skills: [],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Apresente o gráfico de barras: cada barra representa uma categoria, e um número maior pede uma barra mais comprida. Mostre três categorias com 2, 5 e 7 ocorrências em barras que partem do mesmo ponto.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Peça ao aluno que escolha o gráfico para os dados visita 6, telefonema 3 e mensagem 8; mostre as três opções como gráficos de barras com os nomes visíveis. A correta mantém 6–3–8; inclua a opção tentadora 6–8–3.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Nomes compridos ficam apertados sob barras em pé; com barras deitadas, há espaço para o nome ao lado de cada uma sem mudar os valores. Compare duas versões dos mesmos dados: atendimento presencial 5, pedido pelo aplicativo 8 e retirada com agendamento 3.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Para entrega na portaria do prédio 7 e retirada em horário combinado 4, peça que o aluno escolha entre dois desenhos com os mesmos comprimentos: barras deitadas com nomes inteiros ou barras em pé com nomes cortados. A segunda é tentadora porque os comprimentos estão certos.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description:
          "Transformar contagens por categoria em barras com comprimentos correspondentes e nomes que possam ser lidos.",
        example:
          "Para 3, 6 e 4 pedidos em três canais, desenhar barras de comprimentos 3, 6 e 4 junto aos respectivos nomes.",
        hard: true,
        name: "Criar um gráfico de barras",
        topic: "Gráficos de barras",
        useCase:
          "Apresentar contagens de pedidos ou respostas para comparar categorias no trabalho.",
      },
    ],
    title: "Gráficos de barras",
  },
  "pt-imagens-e-legendas-beginner": {
    canDo: "Escolher a legenda que corresponde ao que uma imagem mostra",
    description:
      "Comparar imagem e legenda pelo que aparece nas duas: quem ou o quê, a ação e detalhes como cor e quantidade.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "Guess first: a picture shows Danilo standing at a door holding a closed red umbrella. Which caption fits: he holds a closed red umbrella; he walks in the rain under an open red umbrella; he holds a red backpack.",
        kind: "hook",
        skills: [],
        visual: "Danilo standing at a door, holding a closed red umbrella; no rain.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "A caption is the text that goes with a picture, like a label: it should say what the picture shows. Check three things in both: who or what, the action, and details like color and quantity.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "The picture shows Otávio standing next to a blue bicycle; he isn't riding it. The learner picks the caption that fits. Tempting wrong caption: 'Otávio rides a blue bicycle' (right color and object, wrong action).",
        kind: "check",
        skills: [0],
        visual: "Otávio standing still next to a blue bicycle, both feet on the ground.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief:
          "Quantity matters too: three boxes stacked fit 'Três caixas empilhadas', not 'Duas caixas empilhadas'.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Two scenes side by side, labeled 1 and 2: in 1 Nayara puts a book into a red box; in 2 she takes a book out of it. The learner picks which scene fits 'Nayara coloca um livro na caixa vermelha'. Tempting wrong answer: scene 2 (same box and book, opposite action).",
        kind: "application",
        skills: [0],
        visual:
          "Two panels labeled 1 and 2: in 1 Nayara puts a book into a red box; in 2 she takes a book out of the same red box.",
        visualKind: "picture",
      },
    ],
    skills: [
      {
        description:
          "A caption fits a picture when who or what, the action and the details (color, quantity) all match what the picture shows.",
        example:
          "Otávio standing next to a blue bike fits 'Otávio está ao lado de uma bicicleta azul'.",
        hard: false,
        name: "Relacionar imagem e legenda",
        topic: "Imagens e legendas",
        useCase: "Interpretar charges, anúncios e fotos com legenda em provas de português.",
      },
    ],
    title: "Imagens e legendas",
  },
  "pt-tabela-e-grafico-beginner": {
    canDo: "Ler uma tabela e um gráfico de barras e comparar seus valores",
    description:
      "Encontrar um valor exato numa tabela, comparar categorias num gráfico de barras e saber o que os dados não dizem.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief:
          "A sector's office kept a table of official letters received per month: May 40, June 30, July 45. Guess first which month had the fewest.",
        kind: "hook",
        skills: [],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "A table puts each record in a row: find the row, then read the column you need. Use the same letters table (May 40, June 30, July 45).",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "A bar chart of letters answered per month (May 35, June 36, July 40). The learner says in which month more letters were answered than received (June: 36 answered, 30 received). Tempting wrong answer: July, the tallest bar.",
        kind: "check",
        skills: [0, 1],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "Data shows only what was recorded: answering more letters than were received in June doesn't mean a mistake, since some may have arrived in May.",
        kind: "explanation",
        skills: [1],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief:
          "A table of bikes available at a station by hour (7h: 9, 8h: 5, 9h: 9). The learner picks the two hours with the same number. Tempting wrong answer: 8h and 9h.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description: "Find an exact value in a table by its row and column, and compare values.",
        example: "In the table, June has 30 letters received.",
        hard: false,
        name: "Ler valores numa tabela",
        topic: "Tabelas",
        useCase: "Questões de raciocínio e interpretação de dados em concursos.",
      },
      {
        description: "Compare categories in a bar chart and say only what the data supports.",
        example: "In June, 36 letters were answered and 30 received.",
        hard: false,
        name: "Comparar dados num gráfico de barras",
        topic: "Gráficos",
        useCase: "Ler relatórios e indicadores no trabalho.",
      },
    ],
    title: "Tabela e gráfico de barras",
  },
} as const satisfies Record<string, LessonSpec>;
