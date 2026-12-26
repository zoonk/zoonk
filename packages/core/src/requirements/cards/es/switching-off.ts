import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { LO_3_2018 } from "./texts";

const source = [{ article: "artículo 88.3", text: LO_3_2018.id }];

export const esSwitchingOff: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: source,
      id: "course",
      words: {
        en: "Using work phones and apps sensibly, so nobody is worn out by them",
        es: "Usar el móvil y las aplicaciones del trabajo con cabeza, para que nadie acabe agotado",
      },
    },
    {
      by: "company",
      from: [...source, { article: "artículo 88.2", text: LO_3_2018.id }],
      id: "policy",
      todo: { en: "Write your policy on switching off", es: "Escribir tu política de desconexión" },
      words: {
        en: "A policy on switching off after work, for managers and remote work too, with how to do it and the training on it. It follows your collective agreement or, without one, what you agree with the staff’s representatives, whom you hear first",
        es: "Una política de desconexión, también para la dirección y el trabajo a distancia, con cómo ejercerla y qué formación hay. Sigue el convenio o, si no lo hay, lo acordado con los representantes del personal, a los que escuchas antes",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [silent(LO_3_2018)],
  cost: [NOT_READ],
  groups: [
    {
      again: [silent(LO_3_2018)],
      first: [silent(LO_3_2018)],
      from: source,
      holds: [silent(LO_3_2018)],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(LO_3_2018)],
      reaches: [],
      starts: [silent(LO_3_2018)],
      who: { en: "Everybody, managers too", es: "Todo el personal, también la dirección" },
    },
  ],
  id: "es-switching-off",
  languages: ["es"],
  name: { en: "Switching off after work", es: "Desconexión digital" },
  online: [silent(LO_3_2018)],
  places: [{ country: "ES" }],
  proof: { keepFor: [silent(LO_3_2018)], keeps: [silent(LO_3_2018)] },
  subject: "switchingOff",
  texts: [LO_3_2018],
  who: {
    from: source,
    words: {
      en: "Every employer in Spain, of any size. The policy says what training there is, and the law sets no hours or dates for it.",
      es: "Todo empleador en España, de cualquier tamaño. La política dice qué formación hay, y la ley no fija horas ni fechas.",
    },
  },
});
