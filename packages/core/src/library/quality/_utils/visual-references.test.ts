import { brazilRegionsMapFixture } from "@zoonk/testing/fixtures/map-visuals";
import { pressurePlotFixture } from "@zoonk/testing/fixtures/plot-visuals";
import { describe, expect, it } from "vitest";
import { getChartProblems, getVisualProblems, pointsAtFigure } from "./visual-references";

const CHART = {
  axisStart: null,
  categories: ["Maio", "Junho"],
  categoryLabel: "Mês",
  chart: "bar" as const,
  kind: "chart" as const,
  series: [{ name: "Ofícios recebidos", values: [40, 30] }],
  source: null,
  title: "Ofícios por mês",
  unit: null,
  valueLabel: "Ofícios",
};

const MISSING_PHRASES = [
  ["chart", "of kind chart"],
  ["image", "point at a picture"],
  ["map", "point at a map"],
  ["panels", "numbered drawings"],
  ["table", "Markdown"],
  ["timeline", "of kind timeline"],
] as const;

function pointedAt(language: string, text: string): string[] {
  const problems = getVisualProblems({
    language,
    shown: { hasImage: false, texts: [text], visual: null },
  });

  return MISSING_PHRASES.filter(([, phrase]) =>
    problems.some((problem) => problem.includes(phrase)),
  ).map(([kind]) => kind);
}

describe("what a screen's words point at", () => {
  it("finds the pictures, tables, charts and timelines a text points the learner at", () => {
    expect(
      pointedAt("pt", "Na imagem, Otávio está parado ao lado de uma bicicleta azul."),
    ).toStrictEqual(["image"]);

    expect(pointedAt("pt", "Na placa da imagem, o Centro fica em frente.")).toStrictEqual([
      "image",
    ]);

    expect(
      pointedAt("pt-BR", "Uma tabela mostra bicicletas disponíveis. No gráfico, a linha sobe."),
    ).toStrictEqual(["chart", "table"]);

    expect(
      pointedAt("en", "Look at the picture. The timeline below shows when each law passed."),
    ).toStrictEqual(["image", "timeline"]);
  });

  it("reads only the words a learner reads, never the code a screen shows", () => {
    const text = [
      "What does this program print?",
      "```python",
      'print("Look at the image below")',
      "```",
      "And `see the image below`?",
    ].join("\n");

    const problems = getVisualProblems({
      language: "en",
      shown: { hasImage: false, texts: [text], visual: null },
    });

    expect(problems).toStrictEqual([]);
    expect(pointsAtFigure({ language: "en", text })).toBe(false);
  });

  it.each([
    ["en", "Which label marks the steepest rise on this plot?"],
    ["en", "What does this chart tell you about pressure?"],
    ["ja", "このグラフで最も高い点はどれですか？"],
  ])("finds direct %s references to a chart or plot (%s)", (language, text) => {
    expect(pointedAt(language, text)).toStrictEqual(["chart"]);
  });

  it.each([
    ["en", "Record the medication in the chart."],
    ["en", "Plant the seedlings in this plot of land."],
    ["ko", "이 차트에 투약 내용을 기록하세요."],
  ])("allows ordinary %s prose without a chart (%s)", (language, text) => {
    expect(pointedAt(language, text)).toStrictEqual([]);
  });

  it.each([
    [
      "it",
      "Nell'immagine, Giulia è accanto a una bicicletta. Nella tabella ci sono i prezzi.",
      ["image", "table"],
    ],
    ["tr", "Aşağıdaki grafik fiyatları, tabloda ise tarihleri görüyorsun.", ["chart", "table"]],
  ])("finds what a %s text points at", (language, text, kinds) => {
    expect(pointedAt(language, text)).toStrictEqual(kinds);
  });

  it.each([
    ["ja", "地図記号の意図を発表で説明します。次の表現を使って、2つの図形を比べましょう。"],
    ["tr", "Bu şekilde düşünürsen sorun kolaylaşır. Aşağıdaki şekilde ilerle."],
  ])("ignores %s words that only contain a picture's name", (language, text) => {
    expect(pointedAt(language, text)).toStrictEqual([]);
  });

  it("reads numbered drawings or charts as panels, which only one picture side by side shows", () => {
    expect(pointedAt("pt", "Observe os dois desenhos. Desenho 1: barras deitadas.")).toStrictEqual([
      "panels",
    ]);

    expect(
      pointedAt(
        "pt",
        "Qual gráfico mantém cada contagem? Gráfico 2: visita 6, telefonema 3, mensagem 8.",
      ),
    ).toStrictEqual(["panels"]);

    expect(
      pointedAt(
        "pt",
        "Os dois gráficos mais usados são o de barras e o de linhas. Nos desenhos animados, tudo exagera.",
      ),
    ).toStrictEqual([]);

    expect(pointsAtFigure({ language: "pt", text: "Desenho 2: barras em pé." })).toBe(true);
  });

  it("reads diagrams, schemes and infographics as pictures, since only a picture shows them", () => {
    expect(pointedAt("pt", "No diagrama, a seta vai do coração ao pulmão.")).toStrictEqual([
      "image",
    ]);

    expect(pointedAt("pt", "O esquema abaixo mostra as camadas da Terra.")).toStrictEqual([
      "image",
    ]);

    expect(pointedAt("pt", "No infográfico, cada ícone vale mil pessoas.")).toStrictEqual([
      "image",
    ]);

    expect(
      pointedAt("en", "In the diagram, the arrow points from the heart to the lungs."),
    ).toStrictEqual(["image"]);

    expect(
      pointedAt("pt", "O esquema vacinal tem três doses, e o bairro sumiu do mapa."),
    ).toStrictEqual([]);

    expect(pointedAt("en", "The festival put the town on the map.")).toStrictEqual([]);
  });

  it("reads a map as its own reference, shown by a drawn map, a picture or an explored map", () => {
    expect(pointedAt("pt", "Observe o mapa: o Nordeste tem a maior taxa.")).toStrictEqual(["map"]);
    expect(pointedAt("en", "The map below shows each state's share.")).toStrictEqual(["map"]);
    expect(pointedAt("es", "En el mapa, el norte es más seco.")).toStrictEqual(["map"]);
    expect(pointedAt("de", "Auf der Karte liegt Bayern im Süden.")).toStrictEqual(["map"]);
    expect(pointedAt("ja", "下の地図を見てください。")).toStrictEqual(["map"]);
    expect(pointsAtFigure({ language: "pt", text: "No mapa, o Sul é mais claro." })).toBe(true);

    const texts = ["No mapa, o Nordeste aparece na faixa mais alta."];
    const map = brazilRegionsMapFixture();

    for (const shown of [
      { hasImage: false, texts, visual: map },
      { hasImage: true, texts, visual: null },
      { explores: true, hasImage: false, texts, visual: null },
    ]) {
      expect(getVisualProblems({ language: "pt", shown })).toStrictEqual([]);
    }

    expect(
      getVisualProblems({ language: "pt", shown: { hasImage: false, texts, visual: CHART } }),
    ).toStrictEqual([expect.stringContaining("point at a map")]);

    expect(
      getVisualProblems({
        language: "pt",
        shown: { hasImage: false, texts: ["Na foto, o mapa mostra o Sul."], visual: map },
      }),
    ).toStrictEqual([expect.stringContaining("point at a picture")]);

    expect(
      getVisualProblems({ language: "pt", shown: { hasImage: true, texts, visual: map } }),
    ).toStrictEqual([expect.stringContaining("both a picture and a chart, map or timeline")]);
  });

  it.each([
    [
      "de",
      "Die Website sucht diesen Betrag in der Tabelle und zeigt 44 € an.",
      "Auch wenn er auf dem Foto sehr hell ist, erzeugt er kein eigenes Licht.",
      "Welcher Wert ist in der Tabelle am größten?",
      "Was siehst du auf dem Foto?",
    ],
    [
      "en",
      "The site looks up this amount in the table and shows $44.",
      "Even very bright in the photo, it makes no light of its own.",
      "What is the highest value in the table?",
      "What do you see in the photo?",
    ],
    [
      "es",
      "El sitio busca esa cantidad en la tabla y muestra 44 €.",
      "Aunque se ve muy brillante en la foto, no produce luz propia.",
      "¿Cuál es el mayor valor en la tabla?",
      "¿Qué ves en la foto?",
    ],
    [
      "fr",
      "Le site cherche ce montant dans le tableau et affiche 44 €.",
      "Même très brillante sur la photo, elle ne produit pas de lumière.",
      "Quel est le plus grand nombre dans le tableau ?",
      "Que vois-tu sur la photo ?",
    ],
    [
      "it",
      "Il sito cerca questo importo nella tabella e mostra 44 €.",
      "Anche se è luminosa nella foto, non produce luce propria.",
      "Qual è il valore più alto nella tabella?",
      "Che cosa vedi nella foto?",
    ],
    [
      "ja",
      "サイトは表からこの金額を探し、44ドルと表示します。",
      "写真では明るく見えても、自分で光を出しません。",
      "この表で一番大きな値は何ですか？",
      "下の写真には何が見えますか？",
    ],
    [
      "ko",
      "사이트가 표에서 이 금액을 찾아 44달러를 표시해요.",
      "사진에서 밝게 보여도 스스로 빛을 내지 않아요.",
      "아래 표에서 가장 큰 값은 무엇인가요?",
      "아래 사진에 무엇이 보이나요?",
    ],
    [
      "pl",
      "Strona szuka tej kwoty w tabeli i pokazuje 44 zł.",
      "Choć na zdjęciu jest bardzo jasny, nie świeci własnym światłem.",
      "Która wartość w tabeli jest największa?",
      "Co widzisz na zdjęciu?",
    ],
    [
      "pt",
      "O site procura essa quantidade na tabela e mostra R$ 44,00.",
      "Mesmo muito brilhante na foto, ela não fabrica nenhuma luz.",
      "Qual é o maior valor na tabela?",
      "Qual cor você vê na foto?",
    ],
    [
      "tr",
      "Site bu tutarı tabloda arar ve 44 TL gösterir.",
      "Ay fotoğrafta çok parlak görünse de kendi ışığını üretmez.",
      "Tabloda en büyük değer kaç?",
      "Fotoğrafta ne görüyorsun?",
    ],
  ])(
    "separates %s story details from inspection questions",
    (language, table, photo, read, look) => {
      expect(pointedAt(language, table)).toStrictEqual([]);
      expect(pointedAt(language, photo)).toStrictEqual([]);
      expect(pointedAt(language, read)).toStrictEqual(["table"]);
      expect(pointedAt(language, look)).toStrictEqual(["image"]);
    },
  );

  it.each([
    [
      "en",
      [
        "That way the board shows the review in one place, as a finished task.",
        "The two images of Jussara could be paintings.",
        "The stars are what the image shows, made of paint.",
        "Iara leaves the comb beside the strip without touching it.",
        "The ruler did not touch the strip.",
        "Only then does she press the button. What appears in the photo?",
        "In the photo appears the mug on the table.",
        "A small preview of the photo appears near the button.",
        "The floor was only in the live image, which changes when the phone moves.",
        "Where will the new order go in the table?",
      ],
      [
        "Look at the comic strip and choose a line.",
        "In the drawing, which arrow points down?",
        "What appears in the photo?",
        "Look at the two images of Jussara.",
        "In the table below, find the review.",
        "How much is the order in the table below?",
        "Check the table for the price.",
      ],
    ],
    [
      "es",
      [
        "Así el cuadro muestra la revisión en un solo lugar, como tarea terminada.",
        "Las dos imágenes de Jussara pueden ser pinturas.",
        "Las estrellas son lo que muestra la imagen, hechas de pintura.",
        "Iara deja el peine junto a la tira, sin tocarla.",
        "La regla no tocó la tira.",
        "Solo entonces pulsa el botón. ¿Qué aparece en la foto?",
        "En la foto aparece la taza sobre la mesa.",
        "Aparece una imagen pequeña de la foto junto al botón.",
        "El suelo solo estaba en la imagen en vivo, que cambia al mover el teléfono.",
        "¿Dónde se anotará el nuevo pedido en la tabla?",
      ],
      [
        "Observa la tira cómica y elige una frase.",
        "En el dibujo, ¿qué flecha apunta hacia abajo?",
        "¿Qué aparece en la foto?",
        "Mira las dos imágenes de Jussara.",
        "En la tabla de abajo, encuentra la revisión.",
        "¿Cuánto cuesta el pedido en la tabla de abajo?",
        "Consulta la tabla para encontrar el precio.",
      ],
    ],
  ] as const)(
    "distinguishes %s narrative references from instructions to inspect a visual",
    (language, story, directions) => {
      for (const text of story) {
        expect(pointedAt(language, text)).toStrictEqual([]);
      }

      for (const text of directions) {
        expect(pointedAt(language, text)).not.toStrictEqual([]);
      }
    },
  );

  it.each([
    "Assim o quadro mostra a revisão em um lugar só, o de tarefa acabada.",
    "As duas imagens da Jussara podem ser pinturas.",
    "As estrelas são o que a imagem mostra, feitas de tinta.",
    "Iara deixa o pente ao lado da tirinha, sem tocar.",
    "A régua não encostou na tirinha.",
    "Só então ela aperta o botão. O que aparece na foto?",
    "Na foto aparece a caneca sobre a mesa.",
    "Aparece uma imagem pequena da foto perto do botão.",
    "O chão estava só na imagem ao vivo, que muda quando o celular se mexe.",
    "Onde esse novo pedido vai entrar na tabela?",
  ])("allows an object in the story without requiring a visual (%s)", (text) => {
    expect(pointedAt("pt", text)).toStrictEqual([]);
  });

  it.each([
    ["Observe a tirinha e escolha a fala.", "image"],
    ["No desenho, qual seta aponta para o fundo?", "image"],
    ["O que aparece na foto?", "image"],
    ["Veja as duas imagens da Jussara.", "panels"],
    ["No quadro abaixo, encontre a revisão.", "table"],
    ["Quanto custa o pedido na tabela abaixo?", "table"],
    ["Consulte a tabela para achar o preço.", "table"],
  ])("still requires what the learner is asked to inspect (%s)", (text, kind) => {
    expect(pointedAt("pt", text)).toContain(kind);
  });

  it("does not join a title to a different sentence to invent a reference", () => {
    expect(
      getVisualProblems({
        language: "pt",
        shown: {
          hasImage: false,
          texts: [
            "O atalho para ver a foto",
            "Ao lado do botão de captura aparece uma imagem pequena.",
          ],
          visual: null,
        },
      }),
    ).toStrictEqual([]);
  });

  it("ignores pictures that are part of a story, figures of speech and the periodic table", () => {
    expect(
      pointedAt(
        "pt",
        "O cartaz traz a foto do prefeito para promover sua imagem. Na figura de linguagem chamada metáfora, na tabela periódica e no quadro da sala…",
      ),
    ).toStrictEqual([]);

    expect(pointsAtFigure({ language: "en", text: "The mayor put his photo on the poster." })).toBe(
      false,
    );
  });
});

describe(getChartProblems, () => {
  it("permits repeated x coordinates for scatter, while a line follows increasing x", () => {
    const plot = pressurePlotFixture();

    const points = [
      { label: null, x: 2, y: 5 },
      { label: "Peak", x: 2, y: 9 },
    ];

    const series = { name: "Position", points };

    expect(
      getChartProblems({
        language: "en",
        visual: { ...plot, series: [{ ...series, mark: "points" }] },
      }),
    ).toStrictEqual([]);

    expect(
      getChartProblems({
        language: "en",
        visual: { ...plot, series: [{ ...series, mark: "line" }] },
      }),
    ).toStrictEqual([expect.stringContaining("strictly increasing x")]);
  });

  it("checks every series, point and reference even before a chart is stored", () => {
    const plot = pressurePlotFixture();

    expect(getChartProblems({ language: "en", visual: { ...plot, series: [] } })).toStrictEqual([
      "The chart needs at least one series.",
    ]);

    const flaws = getChartProblems({
      language: "en",
      visual: {
        ...plot,
        references: [{ label: "Control", y: Number.NaN }],
        series: [
          { mark: "line", name: "Assembly A", points: [{ label: "Peak", x: 1, y: Infinity }] },
          { mark: "points", name: "assembly A", points: [{ label: "peak", x: 3, y: 4 }] },
          { mark: "points", name: "Assembly B", points: [] },
        ],
      },
    });

    expect(flaws).toStrictEqual([
      "Chart series names must be unique.",
      expect.stringContaining("without finite x and y"),
      expect.stringContaining("at least two points"),
      expect.stringContaining("has no points"),
      expect.stringContaining("without a finite y"),
      "Plot point labels must be unique.",
    ]);
  });
});

describe(getVisualProblems, () => {
  it("satisfies a chart reference with a numeric plot", () => {
    const problems = getVisualProblems({
      language: "en",
      shown: {
        hasImage: false,
        texts: ["Read the chart to see when the pressure falls."],
        visual: pressurePlotFixture(),
      },
    });

    expect(problems).toStrictEqual([]);
  });

  it("passes a screen that shows what it points at", () => {
    expect(
      getVisualProblems({
        language: "pt",
        shown: {
          hasImage: false,
          texts: [
            "A tabela abaixo mostra os horários.\n\n| Hora | Ônibus |\n|---|---:|\n| 7h | 3 |",
            "No gráfico, junho tem menos.",
          ],
          visual: CHART,
        },
      }),
    ).toStrictEqual([]);
  });

  it("refuses pictures where none can be drawn, uneven charts and ragged tables", () => {
    const problems = getVisualProblems({
      canShowImage: false,
      language: "en",
      shown: {
        hasImage: false,
        texts: ["Look at the photo of the street.\n\n| Hour | Buses |\n|---|---|\n| 7 | 3 | 9 |"],
        visual: { ...CHART, series: [{ name: "Received", values: [40] }] },
      },
    });

    expect(problems).toStrictEqual([
      expect.stringContaining("can't show one"),
      expect.stringContaining("| 7 | 3 | 9 |"),
      expect.stringContaining("has 1 values for 2 categories"),
    ]);
  });

  it("asks for at most two numbered drawings in one picture, or one chart to ask about", () => {
    const shown = {
      hasImage: false,
      texts: ["Qual desenho mostra 3, 6 e 4?", "Desenho 1: 3–4–6", "Desenho 3: 6–3–4"],
      visual: CHART,
    };

    expect(getVisualProblems({ language: "pt", shown })).toStrictEqual([
      expect.stringContaining("never more than two"),
    ]);

    expect(
      getVisualProblems({ language: "pt", shown: { ...shown, hasImage: true, visual: null } }),
    ).toStrictEqual([]);
  });

  it("counts a template explored on the screen as the map, diagram or timeline its words point at", () => {
    const shown = {
      explores: true,
      hasImage: false,
      texts: ["No mapa abaixo, veja até onde o império chegou. A linha do tempo mostra quando."],
      visual: null,
    };

    expect(getVisualProblems({ language: "pt", shown })).toStrictEqual([]);

    expect(
      getVisualProblems({ language: "pt", shown: { ...shown, hasImage: true } }),
    ).toStrictEqual([expect.stringContaining("show one of them")]);
  });

  it("refuses a chart drawn with characters", () => {
    const problems = getVisualProblems({
      language: "pt",
      shown: {
        hasImage: false,
        texts: ["Exemplo: barras de Marília.\n```\n216 | █\n212 | █\n208 | █ █\n200 +-------\n```"],
        visual: null,
      },
    });

    expect(problems).toStrictEqual([expect.stringContaining("with characters")]);
  });

  it("lets code print a table of results without reading it as a drawn chart", () => {
    const problems = getVisualProblems({
      language: "en",
      shown: {
        hasImage: false,
        texts: [
          "The query returns:\n```sql\n+------+-------+\n| city | total |\n+------+-------+\n| Rio  |    12 |\n+------+-------+\n```",
        ],
        visual: null,
      },
    });

    expect(problems).toStrictEqual([]);
  });
});
