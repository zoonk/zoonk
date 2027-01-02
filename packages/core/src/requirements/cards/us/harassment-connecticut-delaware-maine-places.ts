import { type LawCard } from "../../requirement-contract";
import { CONNECTICUT, DELAWARE, MAINE } from "./places";

/** Each state's own name and people, since a company hears of its own alone. */
export const HARASSMENT_IN_PLACE: LawCard["inPlace"] = [
  {
    name: {
      en: "Sexual harassment at work, Connecticut",
      es: "Acoso sexual en el trabajo, Connecticut",
    },
    place: CONNECTICUT,
    who: {
      en: "Everybody from 3 employees, and only the managers in smaller companies.",
      es: "Todos a partir de 3 personas empleadas, y solo quien supervisa en empresas más pequeñas.",
    },
  },
  {
    name: { en: "Sexual harassment at work, Delaware", es: "Acoso sexual en el trabajo, Delaware" },
    place: DELAWARE,
    who: {
      en: "Companies with 50 or more people in the state.",
      es: "Empresas con 50 personas o más en el estado.",
    },
  },
  {
    name: { en: "Sexual harassment at work, Maine", es: "Acoso sexual en el trabajo, Maine" },
    place: MAINE,
    who: {
      en: "New hires in a workplace of 15 or more.",
      es: "Quien entra a un lugar de trabajo de 15 personas o más.",
    },
  },
];
