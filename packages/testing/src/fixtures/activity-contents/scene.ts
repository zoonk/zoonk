function row(positions: string, states: number[], fair = false) {
  return { fair, positions, states };
}

function chargedRod(index: number) {
  return {
    causes: [index],
    rows: [
      row("00", [0, 1]),
      row("01", index === 0 ? [1, 1] : [0, 2], true),
      row("10", [2, 2]),
      row("11", [3, 3]),
    ],
  };
}

export const rods = {
  check: {
    explanation:
      "O vento também move o papel. Sem vento, só o bastão carregado atrai a tira ao se aproximar.",
    kind: "interaction",
  },
  fields: {
    rounds: [{ start: "10", variants: [chargedRod(0), chargedRod(1)] }],
    switches: [
      { kind: "fan", label: "Ventilador", options: ["Desligado", "Ligado"] },
      { kind: "distance", label: "Bastões", options: ["Longe", "Perto, sem tocar"] },
    ],
    things: [
      { item: "strip", name: "Bastão A" },
      { item: "strip", name: "Bastão B" },
    ],
    timing: "observe",
  },
  practice: {
    bridge: {
      text: "Um dos bastões está carregado. Compare as tiras de papel para descobrir qual.",
      title: "Carga elétrica",
    },
    hints: [
      { text: "Mude a distância e compare cada tira com a de longe." },
      { text: "O vento também pode mover o papel." },
    ],
  },
  prompt: "Teste e marque o bastão carregado.",
  template: "scene",
};
export const light = {
  check: {
    explanation: "O Sol produz luz. A Lua só brilha quando recebe e reflete essa luz.",
    kind: "interaction",
  },
  fields: {
    rounds: ["0", "1"].map((start) => ({
      start,
      variants: [{ causes: [], rows: [row(start, [0, Number(start)], true)] }],
    })),
    switches: [
      {
        kind: "barrier",
        label: "Barreira",
        options: ["Barreira entre o Sol e a Lua", "Barreira depois da Lua"],
      },
    ],
    things: [
      { item: "sun", name: "Sol" },
      { item: "moon", name: "Lua" },
    ],
    timing: "predict",
  },
  practice: {
    bridge: {
      text: "Uma barreira bloqueia a luz. Imagine o que você verá em cada posição.",
      title: "O Sol como estrela",
    },
    hints: [
      { text: "Marque os astros em cada desenho." },
      { text: "Siga o caminho da luz até a barreira." },
    ],
  },
  prompt: "Marque o que vai brilhar em cada caso.",
  template: "scene",
};
export const response = {
  check: { explanation: "Abrir os olhos já é uma resposta, mesmo sem falar.", kind: "interaction" },
  fields: {
    rounds: [
      {
        start: "00",
        variants: [
          {
            causes: [0],
            rows: [
              row("00", [0, 0]),
              row("01", [0, 0]),
              row("10", [1, 0]),
              row("11", [1, 0], true),
            ],
          },
        ],
      },
    ],
    switches: ["A", "B"].map((label) => ({
      kind: "action",
      label,
      options: ["Em repouso", "Chamar e tocar de leve nos ombros"],
    })),
    things: [
      { item: "personA", name: "A" },
      { item: "personB", name: "B" },
    ],
    timing: "observe",
  },
  practice: {
    bridge: {
      text: "O local é seguro. Verifique se cada pessoa adulta reage ao chamado e ao toque.",
      title: "Verificação de resposta",
    },
    hints: [
      { text: "Faça a verificação nas duas pessoas." },
      { text: "Procure uma mudança, mesmo sem ouvir uma palavra." },
    ],
  },
  prompt: "Confira se cada pessoa respondeu.",
  template: "scene",
};
export const indicators = {
  ...light,
  check: {
    explanation: "Só passa corrente pelas duas lâmpadas quando o circuito está fechado.",
    kind: "interaction",
  },
  fields: {
    ...light.fields,
    rounds: ["0", "1"].map((start) => ({
      start,
      variants: [{ causes: [], rows: [row(start, [Number(start), Number(start)], true)] }],
    })),
    switches: [{ kind: "switch", label: "Circuito", options: ["Aberto", "Fechado"] }],
    things: [
      { item: "indicator", name: "A" },
      { item: "indicator", name: "B" },
    ],
  },
  practice: {
    bridge: {
      text: "As lâmpadas estão no mesmo circuito, com uma única chave.",
      title: "Duas lâmpadas em série",
    },
    hints: [
      { text: "Compare as duas posições da chave." },
      { text: "Em qual delas a corrente pode passar?" },
    ],
  },
  prompt: "Marque as lâmpadas que vão acender.",
};
