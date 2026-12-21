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
    setup: {
      repotting: {
        above: [
          "A base das folhas está livre.",
          "Um centímetro de substrato cobre a base das folhas.",
          "Dois centímetros de substrato cobrem a base das folhas.",
        ],
        alt: "Vaso em corte. No início, o torrão está fundo e a base das folhas está livre.",
        below: positions,
        fill: "over",
        potDepth: 12,
        rootHeight: 6,
      },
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
