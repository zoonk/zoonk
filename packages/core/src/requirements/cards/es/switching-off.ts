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
      from: source,
      id: "policy",
      todo: { en: "Write your policy on switching off", es: "Escribir tu política de desconexión" },
      words: {
        en: "A policy on switching off after work, for managers and remote work too, made after hearing the staff’s representatives",
        es: "Una política de desconexión, también para la dirección y el trabajo a distancia, hecha después de escuchar a los representantes del personal",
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
