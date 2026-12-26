import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT } from "./new-texts";
import { CALIFORNIA, WASHINGTON_STATE } from "./places";

const indoors = (article: string) => ({ article, text: CA_HEAT_INDOORS.id });
const outdoors = (article: string) => ({ article, text: CA_HEAT_OUTDOORS.id });
const washington = (article: string) => ({ article, text: WA_HEAT.id });

export const usHeat: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [indoors("(h)(1)"), outdoors("(h)(1)"), washington("(2)")],
      id: "everybody",
      words: {
        en: "Water, rest and shade, the signs of heat illness, and what to do when somebody has them",
        es: "Agua, descanso y sombra, las señales de un golpe de calor, y qué hacer cuando alguien las tiene",
      },
    },
    {
      by: "lesson",
      for: { roles: ["manager"] },
      from: [indoors("(h)(2)"), outdoors("(h)(2)"), washington("(3)")],
      id: "managers",
      words: {
        en: "What whoever leads people does, before leading work in the heat",
        es: "Lo que hace quien supervisa, antes de supervisar trabajo con calor",
      },
    },
  ],
  id: "us-heat",
  languages: ["es"],
  name: {
    en: "Working in the heat, California and Washington State",
    es: "Trabajar con calor, California y estado de Washington",
  },
  places: [CALIFORNIA, WASHINGTON_STATE],
  subject: "heat",
  texts: [CA_HEAT_INDOORS, CA_HEAT_OUTDOORS, WA_HEAT],
  when: {
    again: [{ for: { places: [WASHINGTON_STATE] }, from: [washington("(1)")], months: 12 }],
    first: [{ countedFrom: "newRole", days: 0, from: [indoors("(h)(1)"), washington("(1)")] }],
    words: {
      en: "Before the first work in the heat. In Washington State, every year.",
      es: "Antes del primer trabajo con calor. En el estado de Washington, cada año.",
    },
  },
  who: {
    conditions: [{ work: ["heat"] }],
    from: [indoors("(a)"), outdoors("(h)(1)"), washington("(1) and (2)")],
    people: { en: "Whoever works in the heat", es: "Quien trabaja con calor" },
    words: {
      en: "Companies whose people work outdoors in the heat. In California also indoors, such as a kitchen or a warehouse that gets to 82 °F.",
      es: "Empresas cuyo personal trabaja al aire libre con calor. En California también bajo techo, como una cocina o un almacén que llega a 82 °F.",
    },
  },
});
