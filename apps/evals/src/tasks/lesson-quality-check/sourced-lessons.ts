import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { SOURCED_LESSONS } from "../lesson-writer/sourced-lesson-specs";
import { openOnScene } from "./scene-first";

const taxDeadlines: WrittenLesson = {
  screens: [
    {
      image: null,
      kind: "hookGuess",
      options: [
        { isCorrect: false, text: "Yes, 6 more months to pay" },
        { isCorrect: true, text: "No, the tax is still due in April" },
      ],
      question:
        "You asked for more time to file your federal tax return. Do you also get more time to pay?",
      reveal:
        "No: the extra time is only for filing. The next screens show what that means for your money.",
      visual: null,
    },
    {
      everydayExample: null,
      explore: null,
      image: null,
      kind: "explanation",
      text: "Each spring you report last year's income to the federal government on a **tax return**. For your 2025 income, the return is due **April 15, 2026**. Filing late without asking for more time can cost you penalties.",
      title: "Your return is due in April",
      visual: null,
    },
    {
      everydayExample: null,
      explore: null,
      image: null,
      kind: "explanation",
      text: "If your forms aren't ready, send **Form 4868** by April 15 and you get 6 more months to file: until October 15, 2026. It doesn't delay paying: the tax you owe is still due April 15, 2026, or interest and penalties start.",
      title: "More time to file, not to pay",
      visual: null,
    },
    {
      basis: null,
      context: null,
      image: null,
      kind: "check",
      options: [
        {
          isCorrect: true,
          picture: null,
          reason: "The extension only moves the filing date, so payment stays on April 15.",
          text: "April 15, 2026",
        },
        {
          isCorrect: false,
          picture: null,
          reason:
            "Tempting, since that's her new filing date, but the extension doesn't move payment.",
          text: "October 15, 2026",
        },
        {
          isCorrect: false,
          picture: null,
          reason:
            "Her payment deadline is April 15, even if she files earlier or uses the extension to file later.",
          text: "Whenever she files",
        },
      ],
      question: "Mia sent Form 4868 on April 10, 2026. By when must she pay the tax she owes?",
      standsAlone: true,
      visual: null,
    },
    {
      basis: null,
      context:
        "Jamal freelances in Denver. On April 8, 2026 his receipts are still in a shoebox, but he knows he'll owe about $1,200.",
      image: null,
      kind: "check",
      options: [
        {
          isCorrect: true,
          picture: null,
          reason:
            "He gets until October 15 to file, and paying by April 15 avoids interest and penalties.",
          text: "Send Form 4868 and pay about $1,200 by April 15",
        },
        {
          isCorrect: false,
          picture: null,
          reason:
            "The form gives him time to file, but paying in October adds interest and penalties.",
          text: "Send Form 4868 and pay in October",
        },
        {
          isCorrect: false,
          picture: null,
          reason: "Without the form by April 15, both filing and paying are late.",
          text: "Wait and file everything by October 15",
        },
      ],
      question: "What should he do?",
      standsAlone: true,
      visual: null,
    },
  ],
  summary: {
    ideas: [
      { label: "Filing deadline", text: "Your federal tax return for 2025 is due April 15, 2026." },
      {
        label: "Form 4868 extension",
        text: "Form 4868 gives you until October 15, 2026 to file, but the tax you owe is still due April 15.",
      },
    ],
    shape: "hub",
  },
};

const estabilidade: WrittenLesson = {
  screens: [
    {
      image: null,
      kind: "hookGuess",
      options: [
        { isCorrect: false, text: "2 anos" },
        { isCorrect: true, text: "3 anos" },
        { isCorrect: false, text: "5 anos" },
      ],
      question:
        "Ana passou num concurso e tomou posse. Sem valer ponto: depois de quanto tempo trabalhando no cargo ela pode ganhar a garantia de não ser mandada embora?",
      reveal: "São 3 anos, e ainda falta uma condição. As próximas telas mostram qual.",
      visual: null,
    },
    {
      everydayExample: null,
      explore: null,
      image: null,
      kind: "explanation",
      text: "**Estabilidade** é a garantia de não ser mandado embora por decisão de um chefe. Quem é nomeado por concurso para cargo efetivo ganha essa garantia depois de **três anos** de efetivo exercício, e só se for aprovado numa avaliação do seu trabalho feita por uma comissão.",
      title: "Três anos e uma avaliação",
      visual: null,
    },
    {
      basis: null,
      context: null,
      image: null,
      kind: "check",
      options: [
        {
          isCorrect: true,
          picture: null,
          reason:
            "Os três anos são só uma parte: sem a aprovação na avaliação, ele ainda não é estável.",
          text: "Não, falta ser aprovado na avaliação",
        },
        {
          isCorrect: false,
          picture: null,
          reason:
            "É a pegadinha mais comum: o tempo sozinho não dá estabilidade, a avaliação é obrigatória.",
          text: "Sim, três anos bastam",
        },
        {
          isCorrect: false,
          picture: null,
          reason:
            "A posse não dá estabilidade. Os três anos são de efetivo exercício, contados a partir do início do exercício.",
          text: "Sim, desde a posse",
        },
      ],
      question:
        "Pedro completou três anos de efetivo exercício em cargo efetivo, mas a comissão ainda não avaliou o trabalho dele. Ele já é estável?",
      standsAlone: true,
      visual: null,
    },
    {
      everydayExample: null,
      explore: null,
      image: null,
      kind: "explanation",
      text: "Estabilidade não é para sempre. Por falta ou mau desempenho, o servidor estável pode perder o cargo por uma decisão da Justiça da qual não cabe mais recurso, por um **processo administrativo** (uma apuração feita pelo próprio órgão, em que ele pode se defender) ou por avaliações periódicas do seu trabalho, também com direito a defesa.",
      title: "Estável também pode sair",
      visual: null,
    },
    {
      basis: null,
      context:
        "Lúcia é servidora estável da prefeitura de Recife. O chefe dela acha que ela cometeu uma falta grave.",
      image: null,
      kind: "check",
      options: [
        {
          isCorrect: true,
          picture: null,
          reason:
            "Uma servidora estável só perde o cargo depois de um processo em que possa se defender.",
          text: "Não, antes vem um processo com direito a defesa",
        },
        {
          isCorrect: false,
          picture: null,
          reason: "O chefe pode abrir o processo, mas não decide sozinho nem na hora.",
          text: "Sim, falta grave permite demitir na hora",
        },
        {
          isCorrect: false,
          picture: null,
          reason:
            "Pagar indenização não substitui o processo: acusada de falta grave, ela só perde o cargo depois de um processo em que possa se defender.",
          text: "Sim, se a prefeitura pagar uma indenização",
        },
      ],
      question: "O chefe pode demiti-la no mesmo dia, sem processo?",
      standsAlone: true,
      visual: null,
    },
  ],
  summary: {
    ideas: [
      {
        label: "Estabilidade em três anos",
        text: "Quem é nomeado por concurso para cargo efetivo fica estável depois de três anos de efetivo exercício, se for aprovado na avaliação do seu trabalho feita por uma comissão.",
      },
      {
        label: "Perda do cargo",
        text: "Por falta ou mau desempenho, o servidor estável pode perder o cargo por decisão judicial definitiva, por processo administrativo ou por avaliação periódica, sempre com direito a defesa.",
      },
    ],
    shape: "hub",
  },
};

const lostPostGuess: WrittenScreen = {
  image: null,
  kind: "hookGuess",
  options: [
    { isCorrect: false, text: "Não, nunca mais" },
    { isCorrect: true, text: "Sim, nos casos que a Constituição prevê" },
    { isCorrect: false, text: "Só se ela pedir para sair" },
  ],
  question: "Depois de estável, Ana ainda pode perder o cargo?",
  reveal: "Sim, nos casos que a Constituição prevê. A próxima tela mostra quais são.",
  visual: null,
};

/** Recorded before every lesson opened on a scene; the guess now follows the first explanation. */
export const SOURCED_BASE_LESSONS = {
  estabilidade: openOnScene(
    { ...SOURCED_LESSONS["pt-estabilidade"], lesson: estabilidade },
    {
      order: [1, 0, 3, 2, 4],
      plan: {
        brief:
          "Ana passou num concurso e tomou posse na prefeitura, e uma colega diz que agora ela está garantida para sempre. Termine na pergunta aberta: é isso mesmo?",
        changes: {
          0: {
            brief:
              "Pergunte, sem valer ponto, se depois de estável Ana ainda pode perder o cargo: nunca mais; sim, nos casos que a Constituição prevê; só se ela pedir para sair. A resposta é a segunda; a próxima tela mostra os casos.",
          },
        },
        order: [1, 0, 3, 2, 4],
        picture:
          "Ana, adulta, recebe o crachá no primeiro dia na prefeitura, ao lado de uma colega.",
      },
      rewrites: { 0: lostPostGuess },
      scene: {
        image: {
          alt: "Ana recebe o crachá no primeiro dia na prefeitura, ao lado de uma colega sorridente.",
          prompt:
            "Ana, adulta, recebe o crachá no primeiro dia na prefeitura, ao lado de uma colega.",
        },
        kind: "hookText",
        text: "Ana passou num concurso e tomou posse na prefeitura. No primeiro dia, uma colega diz: “Agora você está garantida para sempre.” Será que é isso mesmo?",
        visual: null,
      },
    },
  ),
  taxDeadlines: openOnScene(
    { ...SOURCED_LESSONS["en-tax-deadlines"], lesson: taxDeadlines },
    {
      order: [1, 0, 2, 3, 4],
      plan: {
        brief:
          "In April, Dana is swamped at work, so she asks for more time to file her federal taxes and plans to deal with all of it in October. End on the open question: what could go wrong?",
        order: [1, 0, 2, 3, 4],
        picture: "Dana at a cluttered kitchen table in April, with tax forms and a laptop.",
      },
      scene: {
        image: {
          alt: "Dana sits at a cluttered kitchen table with tax forms and a laptop.",
          prompt:
            "Dana, an adult, at a cluttered kitchen table in April, with tax forms and a laptop.",
        },
        kind: "hookText",
        text: "In April, Dana is swamped at work, so she asks for more time to file her federal taxes. Relieved, she plans to deal with all of it in October. What could go wrong?",
        visual: null,
      },
    },
  ),
};
