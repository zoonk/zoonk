import { type LawGroup } from "../../requirement-contract";
import { NOT_READ, silent } from "../unsaid";
import { CALIFORNIA, FLORIDA, ILLINOIS, OREGON, TEXAS, WASHINGTON_STATE } from "./places";
import { CA_FOOD, CA_FOOD_MANAGER, CA_FOOD_WHO } from "./texts/california-customers";
import { FL_FOOD, FL_FOOD_MANAGER, TX_FOOD, TX_FOOD_ANSWERS } from "./texts/south";
import { WA_FOOD } from "./texts/washington";
import { IL_FOOD, IL_FOOD_ANSWERS, OR_FOOD } from "./texts/west-and-midwest";

export const foodHandlerGroups: LawGroup[] = [
  {
    again: [NOT_READ],
    first: [
      {
        countedFrom: "firstDay",
        for: { places: [FLORIDA] },
        from: [{ article: "(5)", text: FL_FOOD.id }],
        kind: "says",
        limits: [{ days: 60 }],
      },
      {
        countedFrom: "firstDay",
        for: { places: [WASHINGTON_STATE] },
        from: [{ article: "69.06.050", text: WA_FOOD.id }],
        kind: "says",
        limits: [{ days: 14 }],
      },
      {
        countedFrom: "firstDay",
        for: { places: [OREGON] },
        from: [{ article: "Food handler card", text: OR_FOOD.id }],
        kind: "says",
        limits: [{ days: 30 }],
      },
      {
        countedFrom: "firstDay",
        from: [
          { article: "(a)(1)", text: CA_FOOD.id },
          { article: "(a)", text: CA_FOOD_WHO.id },
          { article: "Training for food handlers", text: IL_FOOD.id },
          {
            article: "Who is NOT required to have food handler training?",
            text: IL_FOOD_ANSWERS.id,
          },
          { article: "(d)", text: TX_FOOD.id },
        ],
        kind: "says",
        limits: [{ days: 30 }],
        words: {
          en: "The certified manager doesn’t need it.",
          es: "El gerente certificado no la necesita.",
        },
      },
    ],
    from: [
      { article: "(a)(1)", text: CA_FOOD.id },
      { article: "(1)", text: FL_FOOD.id },
      { article: "Training for food handlers", text: IL_FOOD.id },
      { article: "Food handler card", text: OR_FOOD.id },
      { article: "(d)", text: TX_FOOD.id },
      { article: "69.06.010, unpackaged", text: WA_FOOD.id },
    ],
    holds: [
      {
        for: { places: [WASHINGTON_STATE] },
        from: [{ article: "69.06.010", text: WA_FOOD.id }],
        kind: "says",
        months: 36,
        monthsAtFirst: 24,
        words: {
          en: "With more training, a renewal can be good for 5.",
          es: "Con más capacitación, una renovación puede valer 5.",
        },
      },
      {
        for: { places: [TEXAS] },
        from: [{ article: "How long is a card valid?", text: TX_FOOD_ANSWERS.id }],
        kind: "says",
        months: 24,
        words: {
          en: "Unless the card has a day printed on it.",
          es: "Salvo que la tarjeta tenga una fecha impresa.",
        },
      },
      {
        for: { places: [CALIFORNIA, FLORIDA, ILLINOIS, OREGON] },
        from: [
          { article: "(a)(2)", text: CA_FOOD.id },
          { article: "(5)", text: FL_FOOD.id },
          { article: "How long is the certificate valid?", text: IL_FOOD_ANSWERS.id },
          { article: "Food handler card", text: OR_FOOD.id },
        ],
        kind: "says",
        months: 36,
      },
      NOT_READ,
    ],
    id: "handlers",
    lasts: [
      { for: { places: [CALIFORNIA, FLORIDA, TEXAS] }, ...silent(CA_FOOD, FL_FOOD, TX_FOOD) },
      NOT_READ,
    ],
    starts: [NOT_READ],
    who: { en: "Whoever makes, serves or stores food", es: "Quien prepara, sirve o guarda comida" },
  },
  {
    again: [NOT_READ],
    first: [
      {
        countedFrom: "event",
        for: { places: [CALIFORNIA] },
        from: [
          { article: "(e)", text: CA_FOOD_MANAGER.id },
          { article: "(a)", text: CA_FOOD_MANAGER.id },
        ],
        kind: "says",
        limits: [],
        words: {
          en: "Within 60 days of opening, changing owners or losing the person who had it. One person for each place is enough, and they needn’t be there all day.",
          es: "En 60 días desde que abres, cambias de dueño o pierdes a quien lo tenía. Basta una persona por lugar, y no tiene que estar todo el día.",
        },
      },
      {
        countedFrom: "firstDay",
        for: { places: [FLORIDA] },
        from: [{ article: "509.039", text: FL_FOOD_MANAGER.id }],
        kind: "says",
        limits: [{ days: 30 }],
        words: { en: "Every manager.", es: "Cada gerente." },
      },
      {
        countedFrom: "newRole",
        for: { places: [TEXAS] },
        from: [{ article: "(b)", text: TX_FOOD.id }],
        kind: "says",
        limits: [{ days: 0 }],
        words: {
          en: "One is there whenever you’re open.",
          es: "Debe haber uno siempre que el lugar esté abierto.",
        },
      },
      NOT_READ,
    ],
    from: [
      { article: "(a)", text: CA_FOOD_MANAGER.id },
      { article: "509.039", text: FL_FOOD_MANAGER.id },
      { article: "(b)", text: TX_FOOD.id },
    ],
    holds: [
      {
        for: { places: [CALIFORNIA] },
        from: [{ article: "(h)", text: CA_FOOD_MANAGER.id }],
        kind: "says",
        months: 60,
      },
      NOT_READ,
    ],
    id: "food-managers",
    lasts: [NOT_READ],
    places: [CALIFORNIA, FLORIDA, TEXAS],
    starts: [NOT_READ],
    who: { en: "Whoever is in charge of the food", es: "Quien está a cargo de la comida" },
  },
];
