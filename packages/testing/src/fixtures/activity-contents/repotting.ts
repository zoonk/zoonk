/* oxlint-disable no-magic-numbers -- Drawing coordinates in the model's 320 by 200 canvas. */
const crown = "124-10*base";

function line(x: number, y: string, x2: number, y2: string, tone = "ink") {
  return { kind: "line", tone, x: String(x), x2: String(x2), y, y2 };
}

function block(x: number, y: string, width: number, height: string, tone = "ink") {
  return { height, kind: "rectangle", tone, width: String(width), x: String(x), y };
}

function leaves(side: number) {
  return [0, 1, 2].flatMap((i) => {
    const offset = side * (15 + i * 16);

    const point = (t: number) => ({
      x: Math.round(160 + offset * t),
      y: `${crown}-${Math.round((48 - 7 * i) * t * (2 - t) - i * 9 * t * t)}`,
    });

    return Array.from({ length: 7 }, (_, part) => {
      const a = point(part / 7);
      const b = point((part + 1) / 7);
      return line(a.x, a.y, b.x, b.y, "accent");
    });
  });
}

function roots(side: number) {
  return [1, 2, 3].flatMap((i) => {
    const x = 160 + side * 10 * i;

    return [
      line(160, crown, x, `${crown}+23`, "background"),
      line(x, `${crown}+23`, x - side * 4, `${crown}+48`, "background"),
    ];
  });
}

const positions = [
  "O torrão está fundo.",
  "O topo está bem abaixo da borda.",
  "O topo está três centímetros abaixo da borda.",
  "O topo está dois centímetros abaixo da borda.",
  "O topo está um centímetro abaixo da borda.",
  "O topo chega à borda.",
];

export const repotting = {
  check: {
    answer: 0,
    explanation:
      "O topo do torrão deve ficar um pouco abaixo da borda, com a base das folhas livre.",
    inputs: [
      { name: "base", value: 4 },
      { name: "cover", value: 0 },
    ],
    kind: "numeric",
    output: "placement",
    question: "Ajuste a altura da muda no vaso.",
    tolerance: { kind: "absolute", value: 0 },
  },
  fields: {
    outputs: [{ formula: "max(0,abs(base-4)-1)+cover", id: "placement", label: "Posição" }],
    setup: { y: crown },
    shapes: {
      alt: "Vaso em corte. No início, o torrão está fundo e a base das folhas está livre.",
      items: [
        block(72, "64", 8, "125"),
        block(240, "64", 8, "125"),
        block(66, "64", 14, "8"),
        block(240, "64", 14, "8"),
        ...[80, 111, 163, 215].map((x, i) => block(x, "184", i === 0 || i === 3 ? 25 : 46, "6")),
        block(80, "184-10*base", 160, "10*base", "highlight"),
        ...Array.from({ length: 6 }, (_, row) =>
          Array.from({ length: 14 }, (_col, col) => ({
            kind: "ellipse",
            rx: "0.7",
            ry: "0.7",
            tone: "highlight",
            when: { name: "base", values: positions.map((_value, i) => i + 1).slice(row) },
            x: String(84 + col * 11 + (row % 2) * 4),
            y: String(179 - row * 10),
          })),
        ).flat(),
        ...positions.map((description, i) => ({
          ...block(115, crown, 90, "60"),
          description,
          when: { name: "base", values: [i + 1] },
        })),
        ...roots(-1),
        ...roots(1),
        ...leaves(-1),
        ...leaves(1),
        {
          ...block(115, `${crown}-10*cover`, 90, "10*cover", "highlight"),
          description: "Há substrato cobrindo a base das folhas.",
          when: { name: "cover", values: [1, 2] },
        },
      ],
    },
    variables: [
      {
        control: "stepper",
        initial: 2,
        label: "Por baixo do torrão",
        max: 6,
        min: 1,
        name: "base",
        step: 1,
        unit: "cm",
      },
      {
        control: "stepper",
        initial: 0,
        label: "Por cima do torrão",
        max: 2,
        min: 0,
        name: "cover",
        step: 1,
        unit: "cm",
      },
    ],
  },
  practice: {
    bridge: {
      text: "A muda já está no vaso. Você pode colocar substrato por baixo ou por cima do torrão. Veja o que acontece com a base das folhas.",
      title: "Antes de preencher as laterais",
    },
    hints: [
      { text: "Use os botões para mudar cada camada." },
      { text: "Compare a base das folhas com a borda do vaso." },
    ],
  },
  prompt: "Ajuste a altura da muda no vaso.",
  template: "formulaModel",
};
