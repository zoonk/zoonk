import { type LawGroup } from "../../requirement-contract";
import { NOT_READ, silent } from "../unsaid";
import { CALIFORNIA, FLORIDA, MARYLAND, MINNESOTA, NEW_YORK, TEXAS, VIRGINIA } from "./places";
import { CA_HOTELS } from "./texts/california-customers";
import { MD_HOTELS, VA_HOTELS } from "./texts/east";
import { NY_HOTELS } from "./texts/new-york";
import { FL_HOTELS, TX_HOTELS } from "./texts/south";
import { MN_HOTELS } from "./texts/west-and-midwest";

export const hotelGroups: LawGroup[] = [
  {
    again: [
      {
        for: { places: [CALIFORNIA] },
        from: [{ article: "(b)(2)", text: CA_HOTELS.id }],
        kind: "says",
        months: 24,
      },
      silent(NY_HOTELS),
    ],
    first: [
      {
        countedFrom: "newRole",
        for: { places: [CALIFORNIA] },
        from: [{ article: "(b)(1)", text: CA_HOTELS.id }],
        kind: "says",
        limits: [{ months: 6 }],
      },
      {
        countedFrom: "firstDay",
        for: { places: [NEW_YORK] },
        from: [{ article: "(1)(e)", text: NY_HOTELS.id }],
        kind: "says",
        limits: [{ days: 60 }],
      },
      NOT_READ,
    ],
    from: [
      { article: "(b)(3)", text: CA_HOTELS.id },
      { article: "(1)(b)", text: NY_HOTELS.id },
    ],
    holds: [NOT_READ],
    id: "with-guests",
    lasts: [
      {
        for: { places: [CALIFORNIA] },
        from: [{ article: "(b)(1)", text: CA_HOTELS.id }],
        kind: "says",
        minutes: 20,
      },
      silent(NY_HOTELS),
    ],
    places: [CALIFORNIA, NEW_YORK],
    starts: [NOT_READ],
    who: {
      en: "Whoever may meet guests or go into their rooms",
      es: "Quien puede tratar con huéspedes o entrar a sus habitaciones",
    },
  },
  {
    again: [{ from: [{ article: "(C)", text: VA_HOTELS.id }], kind: "says", months: 24 }],
    first: [
      {
        countedFrom: "firstDay",
        from: [{ article: "(C)", text: VA_HOTELS.id }],
        kind: "says",
        limits: [{ months: 6 }],
      },
    ],
    from: [{ article: "(A)", text: VA_HOTELS.id }],
    holds: [NOT_READ],
    id: "managers-and-guests",
    lasts: [silent(VA_HOTELS)],
    places: [VIRGINIA],
    starts: [NOT_READ],
    who: {
      en: "Every manager, whoever regularly deals with guests, and whoever may go into their rooms",
      es: "Todo gerente, quien trata con huéspedes de forma habitual, y quien puede entrar a sus habitaciones",
    },
  },
  {
    again: [{ from: [{ article: "(1)(a)", text: FL_HOTELS.id }], kind: "says", months: 12 }],
    first: [
      {
        countedFrom: "newRole",
        from: [{ article: "(1)(a)", text: FL_HOTELS.id }],
        kind: "says",
        limits: [{ days: 60 }],
      },
    ],
    from: [{ article: "(1)(a)", text: FL_HOTELS.id }],
    holds: [silent(FL_HOTELS)],
    id: "rooms-and-desk",
    lasts: [silent(FL_HOTELS)],
    places: [FLORIDA],
    starts: [silent(FL_HOTELS)],
    who: {
      en: "Whoever cleans the rented rooms, or works at the front desk or where guests check in",
      es: "Quien limpia las habitaciones rentadas, o trabaja en la recepción o donde se registran los huéspedes",
    },
  },
  {
    again: [
      {
        for: { places: [MINNESOTA, TEXAS] },
        from: [
          { article: "subdivision 2(a), every year", text: MN_HOTELS.id },
          { article: "114.0051(a)", text: TX_HOTELS.id },
        ],
        kind: "says",
        months: 12,
      },
      NOT_READ,
    ],
    first: [
      {
        countedFrom: "firstDay",
        from: [
          { article: "Training requirements", text: MD_HOTELS.id },
          { article: "subdivision 2(a)", text: MN_HOTELS.id },
          { article: "114.0051(a)(3)", text: TX_HOTELS.id },
        ],
        kind: "says",
        limits: [{ days: 90 }],
      },
    ],
    from: [
      { article: "At least four rooms", text: MD_HOTELS.id },
      { article: "Training requirements", text: MD_HOTELS.id },
      { article: "subdivision 2(a)", text: MN_HOTELS.id },
      { article: "114.0001", text: TX_HOTELS.id },
      { article: "114.0051(a)", text: TX_HOTELS.id },
    ],
    holds: [NOT_READ],
    id: "everybody",
    isEveryone: true,
    lasts: [
      {
        for: { places: [TEXAS] },
        from: [{ article: "114.0051(a)(1)", text: TX_HOTELS.id }],
        kind: "says",
        minutes: 20,
      },
      NOT_READ,
    ],
    places: [MARYLAND, MINNESOTA, TEXAS],
    starts: [NOT_READ],
    who: { en: "Everybody you employ there", es: "Toda persona que empleas allí" },
  },
];
