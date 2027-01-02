import { type ReadyPoint, type WritingBand } from "./rubric-bands";
import { CONVENTIONS } from "./rubric-shared";

/** In a poem a capital or a mark that isn't there may be a choice, so what's read is whether it's kept to. */
export const POEM_SPELLING: Record<WritingBand, ReadyPoint> = {
  children: {
    codes: ["EF35LP07", "EF02LP09", "L.2.2", "L.3.2", "L.4.2", "L.5.2"],
    criterion: CONVENTIONS,
    description: {
      en: "Everyday words are spelled right, and capitals and marks are used, or left out, the same way all through.",
      es: "Las palabras de todos los días están bien escritas, y las mayúsculas y los signos se usan, o se dejan, igual en todo el poema.",
      pt: "As palavras do dia a dia estão escritas certo, e as maiúsculas e os sinais são usados, ou deixados de fora, do mesmo jeito no poema todo.",
    },
    key: "conventions",
    steps: [
      {
        en: "Most everyday words are right, and a capital or a mark comes and goes.",
        es: "La mayoría de las palabras están bien, y alguna mayúscula o algún signo aparece y desaparece.",
        pt: "A maioria das palavras está certa, e uma maiúscula ou um sinal aparece e some.",
      },
      {
        en: "Many everyday words are off, and it can still be read.",
        es: "Muchas palabras fallan, y aun así se puede leer.",
        pt: "Muitas palavras estão erradas, e ainda dá para ler.",
      },
      {
        en: "The spelling makes it hard to read.",
        es: "La ortografía hace difícil leerlo.",
        pt: "A ortografia dificulta a leitura.",
      },
    ],
  },
  teens: {
    codes: ["EM13LP15", "L.9-10.2", "L.11-12.2"],
    criterion: CONVENTIONS,
    description: {
      en: "Spelling and agreement are right, and where a rule is broken, the reader can feel why.",
      es: "La ortografía y la concordancia están bien, y donde se rompe una regla, se siente por qué.",
      pt: "Ortografia e concordância estão certas, e onde uma regra é quebrada, dá para sentir por quê.",
    },
    key: "conventions",
    steps: [
      {
        en: "Right almost everywhere, with a slip or two that add nothing.",
        es: "Bien casi en todo, con uno o dos errores que no suman nada.",
        pt: "Certas quase sempre, com um ou dois deslizes que não somam nada.",
      },
      {
        en: "In many lines, a slip and a choice look the same.",
        es: "En muchos versos no se distingue un error de una elección.",
        pt: "Em muitos versos, não dá para separar um deslize de uma escolha.",
      },
      {
        en: "Slips in most lines make it hard to follow.",
        es: "Hay errores en casi todos los versos, y cuesta seguirlo.",
        pt: "Há deslizes na maioria dos versos, e fica difícil acompanhar.",
      },
    ],
  },
  youngTeens: {
    codes: ["EF67LP32", "EF08LP04", "EF09LP04", "L.6.2", "L.7.2", "L.8.2"],
    criterion: CONVENTIONS,
    description: {
      en: "Words are spelled right, or changed for a reason the reader can see, and marks are used or left out the same way all through.",
      es: "Las palabras están bien escritas, o cambiadas por una razón que se nota, y los signos se usan o se dejan igual en todo el poema.",
      pt: "As palavras estão escritas certo, ou mudadas por um motivo que dá para perceber, e os sinais são usados ou deixados de fora do mesmo jeito no poema todo.",
    },
    key: "conventions",
    steps: [
      {
        en: "A few slips, and none of them makes the reader stop.",
        es: "Hay algunos errores, y ninguno detiene la lectura.",
        pt: "Há alguns deslizes, e nenhum interrompe a leitura.",
      },
      {
        en: "Slips in many lines, and at times the reader has to go back.",
        es: "Hay errores en muchos versos, y a veces hay que volver atrás.",
        pt: "Há deslizes em muitos versos, e às vezes é preciso voltar.",
      },
      {
        en: "So many slips that it’s hard to follow.",
        es: "Hay tantos errores que cuesta seguirlo.",
        pt: "Há tantos deslizes que fica difícil acompanhar.",
      },
    ],
  },
};
