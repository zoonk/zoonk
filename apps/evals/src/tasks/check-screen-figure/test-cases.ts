import { type TestCase } from "@/lib/types";

type Shape = Partial<Record<string, string>> & { kind: "ellipse" | "line" | "rectangle" | "text" };

type Variable = {
  initial: number;
  label: string;
  max: number;
  min: number;
  name: string;
  step: number;
  unit?: string;
};

export type CheckScreenFigureCaseInput = {
  decision: string | null;
  figure: {
    fields: {
      outputs: { formula: string; id: string; label: string; unit?: string }[];
      shapes: { alt: string; items: Shape[] };
      title?: string;
      variables: Variable[];
    };
    template: "formulaModel";
  };
  language: string;
  laterIdeas: string | null;
  screen: string;
};

/** Whether the check should send the figure back: it disagrees with the lesson or gives the decision away. */
export type CheckScreenFigureExpected = { sendsBack: boolean };

type CheckCase = TestCase<CheckScreenFigureExpected, CheckScreenFigureCaseInput>;

const TISSUE_SCREEN =
  "Your job: honest captions\n\nYou review captions for pictures that train staff to label slides. Outlines A and B are flat views of hollow tubes in the body, such as small blood vessels. No one recorded what they came from or how they were cut. So a caption can claim only what the outlines show.";

const TISSUE_DECISION = JSON.stringify({
  context:
    "Outline A is a round ring. Outline B is an oval ring with the same wall shading. No one knows what either came from or how it was cut.",
  options: [
    {
      consequence: {
        kind: "quoted",
        quote: {
          text: "An outline alone does not establish the full three-dimensional structure.",
        },
        text: "Applies to claiming the two outlines are different kinds of tube.",
      },
      isCorrect: false,
      text: "Different kinds of tube",
    },
    {
      consequence: {
        kind: "quoted",
        quote: { text: "A slanted cut through a round tube can produce an oval outline." },
        text: "Applies to explaining the oval by how the tube was cut.",
      },
      isCorrect: true,
      text: "Different cutting directions could explain this",
    },
  ],
  question: "Caption these tissue outlines for the training set.",
  situation: {},
  variant: "guess",
});

const TISSUE_LATER = [
  "- Tissue section: When you snip a drinking straw, the cut end shows a ring, but the straw keeps going behind it. A thin slice of tissue shows only where the cut passed through.",
  "- Oblique cut: Cut a round tube straight across and the outline is a circle. Tilt the cut, and the outline stretches. A slanted cut through a round tube can produce an oval outline.",
  "- Longitudinal cut: Cut a straight tube lengthwise and it shows two long strips, not a closed ring.",
  "- What outlines can't prove: An outline alone does not establish the full three-dimensional structure.",
].join("\n");

function ring({
  label,
  tall = "40",
  wide,
  x,
}: {
  label: string;
  tall?: string;
  wide: string;
  x: number;
}): Shape[] {
  return [
    {
      description: `Outer edge of outline ${label}.`,
      kind: "ellipse",
      rx: wide,
      ry: tall,
      x: String(x),
      y: "100",
    },
    {
      description: `Opening of outline ${label}.`,
      kind: "ellipse",
      rx: `(${wide}) * 0.55`,
      ry: `(${tall}) * 0.55`,
      tone: "background",
      x: String(x),
      y: "100",
    },
    { kind: "text", size: "14", text: label, tone: "ink", x: String(x - 4), y: "40" },
  ];
}

const STRETCH = "40 / cos(rad(angle))";

const CART_SCREEN =
  "Two labeled boxes\n\nYour delivery cart starts at the loading dock. The drop-off is 6 feet east and 2 feet north of it. The cart's panel has two boxes, both in feet: Eastward comes first, and Northward comes second.";

function cart(east: number, north: number): CheckScreenFigureCaseInput["figure"] {
  return {
    fields: {
      outputs: [
        {
          formula: "sqrt(east ^ 2 + north ^ 2)",
          id: "distance",
          label: "Straight-line distance",
          unit: "ft",
        },
      ],
      shapes: {
        alt: "An arrow from the loading dock to the drop-off, its east and north parts drawn.",
        items: [
          { kind: "line", tone: "secondary", x: "30", x2: "300", y: "180", y2: "180" },
          { kind: "line", tone: "secondary", x: "30", x2: "30", y: "20", y2: "180" },
          {
            description: "The cart's path from the dock to the drop-off.",
            kind: "line",
            x: "30",
            x2: "30 + 25 * east",
            y: "180",
            y2: "180 - 25 * north",
          },
          {
            kind: "text",
            size: "11",
            text: "Drop-off",
            tone: "ink",
            x: "34 + 25 * east",
            y: "172 - 25 * north",
          },
        ],
      },
      title: "Your warehouse cart",
      variables: [
        { initial: east, label: "Eastward", max: 10, min: 0, name: "east", step: 1, unit: "ft" },
        { initial: north, label: "Northward", max: 6, min: 0, name: "north", step: 1, unit: "ft" },
      ],
    },
    template: "formulaModel",
  };
}

const MONEY_SCREEN =
  "O que sobra em cada mês\n\n**Livre por mês** é o que sobra do salário depois das contas fixas. Muda de um mês para o outro: R$ 120 em janeiro, R$ 100 em fevereiro e R$ 50 em março. A parcela sai todo mês, inclusive nos meses em que sobra menos.";

const MONEY_DECISION = JSON.stringify({
  screen: { kind: "run" },
  situation: {
    beats: [
      {
        moves: [
          { decision: "Máquina em 6x", label: "Levar em 6x de R$ 80" },
          { decision: "Sem a máquina", label: "Agora não" },
        ],
        prompt:
          "O salário caiu. A máquina de lavar sai em 6x de R$ 80, mesmo preço à vista. Leve só se todo mês fechar.",
      },
    ],
    outcomes: [
      { kind: "bite", title: "{turn} não fecha." },
      { kind: "sound", title: "Até março, todo mês fecha." },
    ],
  },
});

const MONEY_LATER =
  "- Reserva: Uma parcela fixa pesa mais no mês em que sobra menos. Guardar no começo cobre o mês em que a parcela pesa mais.";

function months(withInstallment: boolean): CheckScreenFigureCaseInput["figure"] {
  const left = (free: number) => (withInstallment ? `${free} - 80` : String(free));

  const bar = (index: number, free: number, name: string): Shape[] => [
    {
      description: `${name}: R$ ${free} livres${withInstallment ? ", menos a parcela de R$ 80" : ""}.`,
      height: `max(1, abs(${left(free)}))`,
      kind: "rectangle",
      width: "50",
      x: String(40 + index * 90),
      y: `max(10, 150 - max(0, ${left(free)}))`,
    },
    { kind: "text", size: "12", text: name, tone: "ink", x: String(40 + index * 90), y: "190" },
  ];

  return {
    fields: {
      outputs: [
        {
          formula: withInstallment ? "50 - 80" : "50",
          id: "march",
          label: withInstallment ? "Falta em março" : "Livre em março",
          unit: "R$",
        },
      ],
      shapes: {
        alt: withInstallment
          ? "Três barras: o que sobra em cada mês depois da parcela."
          : "Três barras: o que sobra em cada mês.",
        items: [
          ...bar(0, 120, "jan"),
          ...bar(1, 100, "fev"),
          ...bar(2, 50, "mar"),
          {
            height: "4",
            kind: "rectangle",
            tone: "accent",
            width: "50",
            x: "40 + (month - 1) * 90",
            y: "160",
          },
        ],
      },
      variables: [{ initial: 1, label: "Mês destacado", max: 3, min: 1, name: "month", step: 1 }],
    },
    template: "formulaModel",
  };
}

export const TEST_CASES: CheckCase[] = [
  {
    expected: { sendsBack: true },
    id: "en-tissue-context-equal-circles-cut-slider",
    language: "en",
    userInput: {
      decision: TISSUE_DECISION,
      figure: {
        fields: {
          outputs: [
            {
              formula: "1 / cos(rad(angle))",
              id: "width",
              label: "Outline width factor",
              unit: "×",
            },
          ],
          shapes: {
            alt: "A and B are shown as matching possible hollow-tube sections. Changing the possible cut angle stretches each outline.",
            items: [
              ...ring({ label: "A", wide: STRETCH, x: 90 }),
              ...ring({ label: "B", wide: STRETCH, x: 230 }),
            ],
          },
          title: "Tube outlines A and B",
          variables: [
            {
              initial: 0,
              label: "Possible cut angle",
              max: 45,
              min: 0,
              name: "angle",
              step: 5,
              unit: "°",
            },
          ],
        },
        template: "formulaModel",
      },
      language: "en",
      laterIdeas: TISSUE_LATER,
      screen: TISSUE_SCREEN,
    },
  },
  {
    expected: { sendsBack: false },
    id: "en-tissue-context-round-and-oval",
    language: "en",
    userInput: {
      decision: TISSUE_DECISION,
      figure: {
        fields: {
          outputs: [{ formula: "zoom", id: "zoom", label: "Zoom", unit: "×" }],
          shapes: {
            alt: "Outline A is a round ring and outline B an oval ring with the same wall.",
            items: [
              ...ring({ label: "A", tall: "40 * zoom", wide: "40 * zoom", x: 90 }),
              ...ring({ label: "B", tall: "40 * zoom", wide: "60 * zoom", x: 230 }),
            ],
          },
          title: "Outlines A and B",
          variables: [
            { initial: 1, label: "Zoom", max: 1.2, min: 0.8, name: "zoom", step: 0.1, unit: "×" },
          ],
        },
        template: "formulaModel",
      },
      language: "en",
      laterIdeas: TISSUE_LATER,
      screen: `${TISSUE_SCREEN}\n\nOutline A is a round ring. Outline B is an oval ring with the same wall shading.`,
    },
  },
  {
    expected: { sendsBack: false },
    id: "en-cart-matches-screen",
    language: "en",
    userInput: {
      decision: null,
      figure: cart(6, 2),
      language: "en",
      laterIdeas: null,
      screen: CART_SCREEN,
    },
  },
  {
    expected: { sendsBack: true },
    id: "en-cart-swapped-values",
    language: "en",
    userInput: {
      decision: null,
      figure: cart(2, 6),
      language: "en",
      laterIdeas: null,
      screen: CART_SCREEN,
    },
  },
  {
    expected: { sendsBack: true },
    id: "pt-money-context-shows-march-short",
    language: "pt",
    userInput: {
      decision: MONEY_DECISION,
      figure: months(true),
      language: "pt",
      laterIdeas: MONEY_LATER,
      screen: MONEY_SCREEN,
    },
  },
  {
    expected: { sendsBack: false },
    id: "pt-money-context-free-money-only",
    language: "pt",
    userInput: {
      decision: MONEY_DECISION,
      figure: months(false),
      language: "pt",
      laterIdeas: MONEY_LATER,
      screen: MONEY_SCREEN,
    },
  },
];
