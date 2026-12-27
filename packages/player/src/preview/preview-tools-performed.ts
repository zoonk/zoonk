/* oxlint-disable no-magic-numbers -- Preview content is literal lesson data. */
import { type PreviewTool, choice, explained } from "./preview-tool";

/** What the learner plays, says, writes or draws themselves. */
export const performedTools: Record<string, PreviewTool> = {
  keyboardFretboard: {
    bridge: [
      "Do alegre ao triste",
      "Você já ouviu o acorde de dó maior, que soa alegre. Vamos mudar uma nota só e ouvir ele ficar triste.",
    ],
    content: {
      check: explained(
        "O mi desceu para a tecla do lado, mi bemol. Dó e sol ficaram onde estavam.",
      ),
      fields: {
        instruments: ["piano", "guitar"],
        start: { kind: "chord", quality: "major", root: "C" },
        target: { kind: "chord", quality: "minor", root: "C" },
      },
      prompt: "Mude dó maior para dó menor.",
      template: "keyboardFretboard",
    },
    hints: ["Toque em uma tecla acesa para soltar.", "A nota do meio desce uma tecla."],
    label: "Keyboard",
  },
  keyboardFretboardByEar: {
    bridge: [
      "De ouvido",
      "Vamos ouvir duas notas e achar as duas no piano. Pode ouvir quantas vezes quiser.",
    ],
    content: {
      check: explained("O som é dó e depois sol."),
      fields: { byEar: true, instruments: ["piano"], target: { kind: "notes", notes: ["C", "G"] } },
      prompt: "Ache as duas notas.",
      template: "keyboardFretboard",
    },
    hints: ["Toque em Ouvir e depois nas teclas.", "A primeira nota é a mais grave do teclado."],
    label: "Keyboard by ear",
  },
  keyboardFretboardGuitar: {
    bridge: [
      "Seu primeiro acorde",
      "No violão, cada dedo aperta uma corda. Vamos montar o acorde de sol maior e ouvir como ele fica.",
    ],
    content: {
      check: explained("Sol maior é sol, si e ré."),
      fields: { instruments: ["guitar"], target: { kind: "chord", quality: "major", root: "G" } },
      prompt: "Monte o acorde de sol maior.",
      template: "keyboardFretboard",
    },
    hints: ["Toque em uma corda para apertar.", "As cordas soltas do meio já são ré, sol e si."],
    label: "Guitar",
  },
  notationPlayer: {
    bridge: [
      "Uma música conhecida",
      "Esta é a “Ode à Alegria”, de Beethoven. Vamos ouvir com os olhos nas notas e ver como elas andam.",
    ],
    content: {
      check: choice("Como as notas andam?", [
        ["Quase sempre para a vizinha", "Mi vai para fá, fá vai para sol: uma do lado da outra."],
        [
          "Quase sempre com saltos",
          "Um salto pula notas. Aqui, quase toda nota vai para a vizinha.",
        ],
      ]),
      fields: {
        notation:
          "X:1\nT:Ode à Alegria\nC:Beethoven, 1824\nM:4/4\nL:1/4\nK:C\nE E F G | G F E D | C C D E | E3/2 D/2 D2 |]",
        tempo: 80,
        view: "staff",
      },
      prompt: "Ouça e siga as notas.",
      template: "notationPlayer",
    },
    hints: ["Toque em tocar.", "Veja se as notas sobem de uma em uma."],
    label: "Notation",
  },
  rhythmTapper: {
    bridge: [
      "A clave do son",
      "Cinco batidas dão o ritmo da música cubana. Vamos ouvir e depois bater junto.",
    ],
    content: {
      check: explained("São três batidas espalhadas e depois duas mais juntas."),
      fields: {
        pattern: "x..x..x...x.x...",
        rounds: 2,
        stepsPerBeat: 4,
        tempo: 90,
        toleranceMs: 100,
      },
      prompt: "Bata a clave.",
      template: "rhythmTapper",
    },
    hints: ["Toque na tela em cada batida.", "Conte: três, depois duas."],
    label: "Rhythm",
  },
  shortWriting: {
    bridge: [
      "Um pedido que recebe resposta",
      "Você precisa da tabela de preços que está com a Bia. “Alguém livre?” ninguém responde. Vamos escrever um pedido melhor.",
    ],
    content: {
      check: {
        explanation: "Com um nome, alguém sabe que é com ele. Com um verbo, sabe o que fazer.",
        kind: "explore",
      },
      fields: {
        parts: [
          {
            id: "message",
            label: "Mensagem para a equipe",
            original: "Alguém livre?",
            sample: "Bia, você me manda a tabela de preços antes do almoço? É para um cliente.",
          },
        ],
        situation: "Um cliente espera a tabela de preços antes do almoço. Ela está com a Bia.",
      },
      prompt: "Reescreva o pedido.",
      template: "shortWriting",
    },
    hints: ["Escreva uma mensagem nova no campo.", "Por qual nome você pode começar?"],
    label: "Short writing",
  },
  sketch: {
    bridge: [
      "Uma caneca na etiqueta",
      "As flores da caneca viraram um borrão na etiqueta da mudança. Vamos desenhar a caneca com poucas linhas.",
    ],
    content: {
      check: {
        explanation:
          "Um retângulo forma o corpo, um oval mostra a abertura e uma curva faz a alça.",
        kind: "explore",
      },
      fields: {
        comparison: "Compare os dois desenhos.",
        construction: {
          alt: "Retângulo com um oval no alto e uma curva na lateral direita.",
          prompt: "A mug",
        },
        criteria: [
          { revision: "Use um retângulo para o corpo.", strength: "O corpo lembra um retângulo." },
          { revision: "Desenhe um oval no alto.", strength: "Um oval mostra a abertura no alto." },
          {
            revision: "Ligue a alça ao corpo nas duas pontas.",
            strength: "A alça toca o corpo nas duas pontas.",
          },
        ],
        reference: { alt: "Caneca branca com flores e alça à direita.", prompt: "A mug" },
      },
      prompt: "Desenhe a caneca com poucas linhas.",
      template: "sketch",
    },
    hints: ["Comece pela maior forma.", "Onde as pontas da alça encostam?"],
    label: "Sketch",
  },
  speak: {
    bridge: [
      "Uma sugestão para o grupo",
      "Os materiais da biblioteca somem. Grave uma sugestão para os voluntários e ouça como ficou.",
    ],
    content: {
      check: {
        explanation: "A pergunta final convida o grupo a decidir quando testar a ideia.",
        kind: "explore",
      },
      fields: {
        sample: "Sugiro uma caixa com etiqueta, para achar tudo. Testamos hoje?",
        situation: "As canetas e fichas da biblioteca vivem sumindo.",
      },
      prompt: "Faça uma sugestão ao grupo.",
      template: "speak",
    },
    hints: [
      "Toque em Gravar e fale com os voluntários.",
      "O que o grupo pode fazer no próximo encontro?",
    ],
    label: "Speak",
  },
};
