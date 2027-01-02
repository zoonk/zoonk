import { type LawCard } from "../../requirement-contract";
import { CALIFORNIA, FLORIDA, MARYLAND, MINNESOTA, NEW_YORK, TEXAS, VIRGINIA } from "./places";

/** Whom it's for in each state, since what a hotel hears is about its own alone. */
export const HOTELS_IN_PLACE: LawCard["inPlace"] = [
  {
    place: CALIFORNIA,
    who: {
      en: "Hotels and motels, for whoever may meet guests or go into their rooms.",
      es: "Hoteles y moteles, para quien puede tratar con huéspedes o entrar en sus habitaciones.",
    },
  },
  {
    place: FLORIDA,
    who: {
      en: "Hotels and motels, for whoever cleans the rooms or works at the front desk.",
      es: "Hoteles y moteles, para quien limpia las habitaciones o trabaja en la recepción.",
    },
  },
  {
    place: MARYLAND,
    who: {
      en: "Hotels and motels with 4 rooms or more, for everybody.",
      es: "Hoteles y moteles con 4 habitaciones o más, para todos.",
    },
  },
  {
    place: MINNESOTA,
    who: {
      en: "Hotels and motels, for everybody who works there, the owner too.",
      es: "Hoteles y moteles, para todos los que trabajan ahí, también el dueño.",
    },
  },
  {
    place: NEW_YORK,
    who: {
      en: "Hotels and motels, for whoever may meet guests or go into their rooms.",
      es: "Hoteles y moteles, para quien puede tratar con huéspedes o entrar en sus habitaciones.",
    },
  },
  {
    place: TEXAS,
    who: {
      en: "Hotels and motels with 11 rooms or more, for everybody you employ yourself.",
      es: "Hoteles y moteles con 11 habitaciones o más, para todas las personas que empleas directamente.",
    },
  },
  {
    place: VIRGINIA,
    who: {
      en: "Hotels and motels, for every manager, whoever regularly deals with guests, and whoever may go into their rooms.",
      es: "Hoteles y moteles, para todo gerente, quien trata con huéspedes de forma habitual, y quien puede entrar en sus habitaciones.",
    },
  },
];
