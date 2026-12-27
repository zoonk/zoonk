import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { DRAWN_PICTURE_SIZE } from "@zoonk/learn/_components/picture-box";
import { entry } from "./preview-entry";
import { activityStep } from "./preview-steps";
import { toolEntries } from "./preview-tools";

type Card = [text: string, first: boolean, why: string];
type Practice = { title: string; text: string; hint: string; prompt: string; explanation: string };

function instructions({ title, text, hint }: Practice, firstHint: string) {
  return { bridge: { text, title }, hints: [{ text: firstHint }, { text: hint }] };
}

function sort(
  input: Practice & { cards: Card[]; excerpt?: string; groups: [string, string][] },
): ActivityContentFor<"categorize"> {
  return {
    check: { explanation: input.explanation, kind: "interaction" },
    fields: {
      ...(input.excerpt && { excerpt: input.excerpt }),
      groups: input.groups.map(([label, rule], index) => ({ id: String(index), label, rule })),
      items: input.cards.map(([text, first, why], index) => ({
        groupId: first ? "0" : "1",
        id: `c${index}`,
        text,
        why,
      })),
    },
    practice: instructions(input, "Escolha um destino para o cartão da vez."),
    prompt: input.prompt,
    template: "categorize",
  };
}

function mark(input: Practice & { lines: [string, string?][] }): ActivityContentFor<"markText"> {
  return {
    check: { explanation: input.explanation, kind: "interaction" },
    fields: {
      excerpt: input.lines.map(([text]) => text).join(" "),
      passages: input.lines.map(([text, reason], index) => ({
        id: `p${index}`,
        text,
        ...(reason && { target: { reason } }),
      })),
    },
    practice: instructions(input, "Toque em um trecho para marcá-lo."),
    prompt: input.prompt,
    template: "markText",
  };
}

const water = sort({
  cards: [
    ["Frasco A · [H H O] [H H O]", true, "Os dois grupos têm dois H e um O."],
    [
      "Frasco B · [H H] [O O] [H H]",
      false,
      "Há tantos H e O quanto em A, mas em moléculas separadas.",
    ],
    ["Frasco C · [O O O] [O O O]", false, "As moléculas são iguais, mas não têm hidrogênio."],
    ["Frasco D · [O H H]", true, "A ordem das letras mudou. Ainda são dois H e um O."],
    [
      "Frasco E · [H H O] [H H O] [O O]",
      false,
      "Há uma molécula de oxigênio junto com as de água. É uma mistura.",
    ],
    ["Frasco F · [O H O] [H H O]", false, "O primeiro grupo tem dois O e um H."],
    ["Frasco G · [H O] [H H O]", false, "Falta um H no primeiro grupo."],
    ["Frasco H · [H H O O]", false, "O grupo tem dois O."],
  ],
  excerpt: "Cada grupo entre colchetes, como [O O], representa uma molécula.",
  explanation: "Na água pura, cada molécula tem dois H e um O.",
  groups: [
    ["Água pura", "Só moléculas de água."],
    ["Não é água pura", "Há pelo menos uma molécula diferente."],
  ],
  hint: "Compare os grupos um a um.",
  prompt: "Separe as amostras.",
  text: "Os frascos de Thaís perderam os rótulos. Vamos descobrir quais contêm água pura pelas moléculas.",
  title: "O que há nos frascos?",
});

const tickets = sort({
  cards: [
    ["Um casal vai com dois filhos · Quantidade", true, "O número de pessoas já é conhecido."],
    [
      "Um casal vai com dois filhos · Total",
      false,
      "A bilheteria calcula o preço dos quatro ingressos.",
    ],
    [
      "A turma quer gastar dois vales de R$ 48 · Quantidade",
      false,
      "A bilheteria calcula quantos ingressos os vales compram.",
    ],
    ["A turma quer gastar dois vales de R$ 48 · Total", true, "Os vales fixam o valor da compra."],
  ],
  explanation: "O mesmo dado pode ser o ponto de partida de um pedido e o resultado de outro.",
  groups: [
    ["Entrada", "Dado fornecido."],
    ["Saída", "Dado calculado."],
  ],
  hint: "O que a pessoa já sabe quando chega?",
  prompt: "Separe os dados de cada pedido.",
  text: "Cada ingresso custa R$ 24. A família quer saber quanto vai pagar. A turma quer saber quantos ingressos pode comprar.",
  title: "Na bilheteria",
});

const repair = mark({
  explanation: "Uma tarefa passa de mão em mão. Na outra, duas pessoas sustentam a mesma peça.",
  hint: "O que cada pessoa conseguiria fazer sozinha?",
  lines: [
    ["Duas pessoas trançam palha, cada uma para sua esteira."],
    [
      "Uma entrega um feixe a quem cobre o teto.",
      "A entrega liga a preparação do material ao trabalho no teto.",
    ],
    ["Duas erguem a mesma viga, uma em cada ponta.", "As duas precisam levantar a viga juntas."],
    ["Outras duas descansam à sombra da casa."],
  ],
  prompt: "Marque duas ações coordenadas.",
  text: "Imagine uma aldeia tupinambá por volta de 1500. Nesta reconstrução, quais ações mostram que as pessoas combinaram o trabalho?",
  title: "O reparo da casa",
});

const story = mark({
  explanation: "O narrador conta os gestos de afeto como se fizessem parte da conta.",
  hint: "Compare o sentido de cada compra e de cada troca.",
  lines: [
    ["Paguei o jantar."],
    ["Dei um abraço na minha irmã."],
    ["Comprei mais dez minutos de estacionamento."],
    ["Comprei mais dez minutos de carinho.", "O carinho vira algo que se compra por minuto."],
    ["Recebi o troco em moedas."],
    ["Recebi de troco outro abraço.", "O abraço toma o lugar das moedas."],
    ["Ela guardou o bilhete com carinho."],
  ],
  prompt: "Marque onde afeto vira moeda.",
  text: "O narrador desconfia do carinho que recebe. Vamos procurar onde ele dá ao afeto um preço.",
  title: "Depois do jantar",
});

const poster = sort({
  cards: [
    ["Toco teclado. Quero começar no violão.", true, "Já toca teclado, mas vai começar no violão."],
    [
      "Toco violão. Quero começar no teclado.",
      false,
      "A turma é de violão. O pedido é de teclado.",
    ],
    ["Nunca toquei. Quero aprender violão.", true, "Quer começar no instrumento do cartaz."],
    ["Quero aperfeiçoar meus solos de violão.", false, "Já toca violão e quer aulas avançadas."],
  ],
  explanation: "A figura mostra o instrumento e as palavras dizem para quem são as aulas.",
  groups: [
    ["Esta turma", "Iniciantes no violão."],
    ["Outra turma", "Outro instrumento ou nível."],
  ],
  hint: "Compare o que a pessoa quer aprender com o desenho e as palavras do anúncio.",
  prompt: "Encaminhe cada pedido.",
  text: "Chegaram mensagens de pessoas interessadas nas aulas. Vamos ver a quem indicar a turma do cartaz.",
  title: "Quem procura esta turma?",
});

const notice = sort({
  cards: [
    [
      "Marcar pelo aplicativo é rápido. Remarcar demora.",
      true,
      "O canal mudou, mas o contraste continua.",
    ],
    [
      "Pelo telefone, remarcar leva poucos minutos. Pelo site, agendar exige longa espera.",
      false,
      "A versão inverte os tempos de espera.",
    ],
    [
      "Para quem já marcou, mudar a data leva tempo, embora a marcação inicial seja rápida.",
      true,
      "A ordem mudou, mas os tempos continuam os mesmos.",
    ],
    ["Marcar e remarcar é rápido.", false, "A espera para remarcar desapareceu."],
    ["Marcar demora. Trocar a data também.", false, "Marcar passou a ser demorado."],
    [
      "Em toda clínica, marcar é rápido e remarcar demora.",
      false,
      "O aviso fala de uma clínica só.",
    ],
  ],
  excerpt:
    "O agendamento pelo site leva poucos minutos. Quem precisa remarcar só consegue atendimento pelo telefone, após longa espera.",
  explanation: "Marcar é rápido, mas mudar a data demora nessa clínica.",
  groups: [
    ["Mantém a ideia", "Preserva o contraste."],
    ["Muda a ideia", "Altera ou amplia a conclusão."],
  ],
  hint: "O que o leitor entende de cada versão como um todo?",
  prompt: "Separe as versões do aviso.",
  text: "A clínica vai reescrever o aviso. Quais versões preservam a ideia central?",
  title: "O aviso da clínica",
});

const sortedEntries = [
  { content: water, id: "purity", label: "Substâncias químicas" },
  { content: tickets, id: "tickets", label: "Função: entrada e saída" },
  { content: repair, id: "repair", label: "Os Tupinambá no litoral" },
  { content: story, id: "narrator", label: "Narrativa literária" },
  { content: poster, id: "poster", label: "Peça gráfica" },
  { content: notice, id: "notice", label: "Ideia central e informações de apoio" },
].map(({ id, label, content }) =>
  entry({
    group: "Practice",
    id: `practice-${id}`,
    label,
    lesson: { language: "pt" },
    screen: (stepId) =>
      activityStep({
        content,
        id: stepId,
        image:
          content === poster
            ? {
                ...DRAWN_PICTURE_SIZE.scene,
                alt: "Desenho de um violão ao lado de “Aulas em grupo para quem vai começar”.",
                id: "guitar",
                url: "/guitar-class.png",
              }
            : null,
      }),
  }),
);

export const practiceEntries = [...sortedEntries, ...toolEntries];
