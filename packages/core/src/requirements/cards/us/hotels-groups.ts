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
      {
        for: { places: [VIRGINIA] },
        from: [{ article: "(C)", text: VA_HOTELS.id }],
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
        for: { places: [VIRGINIA] },
        from: [{ article: "(C)", text: VA_HOTELS.id }],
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
      { article: "(A)", text: VA_HOTELS.id },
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
      silent(NY_HOTELS, VA_HOTELS),
    ],
    reaches: [{ does: ["hotel"], places: [CALIFORNIA, NEW_YORK, VIRGINIA] }],
    starts: [NOT_READ],
    who: {
      en: "Whoever often deals with guests: at reception, in the rooms, with their luggage or driving them",
      es: "Quien trata seguido con huéspedes: en la recepción, en las habitaciones, con su equipaje o llevándolos",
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
    reaches: [{ does: ["hotel"], places: [FLORIDA] }],
    starts: [silent(FL_HOTELS)],
    who: {
      en: "Whoever cleans the rented rooms or works at the front desk",
      es: "Quien limpia las habitaciones rentadas o trabaja en la recepción",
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
    reaches: [
      { count: { min: 4, of: "hotelRooms" }, does: ["hotel"], places: [MARYLAND] },
      { does: ["hotel"], places: [MINNESOTA] },
      { count: { min: 11, of: "hotelRooms" }, does: ["hotel"], places: [TEXAS] },
    ],
    starts: [NOT_READ],
    who: { en: "Everybody who works there", es: "Toda persona que trabaja allí" },
  },
];
