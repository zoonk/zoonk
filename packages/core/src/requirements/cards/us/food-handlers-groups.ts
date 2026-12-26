import { type LawGroup } from "../../requirement-contract";
import { NOT_READ, silent } from "../unsaid";
import { CALIFORNIA, FLORIDA, ILLINOIS, OREGON, TEXAS, WASHINGTON_STATE } from "./places";
import { CA_FOOD, CA_FOOD_MANAGER } from "./texts/california-customers";
import { FL_FOOD, FL_FOOD_MANAGER, TX_FOOD, TX_FOOD_ANSWERS } from "./texts/south";
import { WA_FOOD } from "./texts/washington";
import { IL_FOOD, OR_FOOD } from "./texts/west-and-midwest";

export const foodHandlerGroups: LawGroup[] = [
  {
    again: [
      {
        for: { places: [ILLINOIS] },
        from: [{ article: "Training for food handlers", text: IL_FOOD.id }],
        kind: "says",
        months: 36,
      },
      NOT_READ,
    ],
    except: [
      {
        for: { is: { isGroceryStore: true }, places: [CALIFORNIA] },
        from: [{ article: "(e)", text: CA_FOOD.id }],
        words: {
          en: "California’s grocery and convenience stores",
          es: "Los supermercados y tiendas de conveniencia de California",
        },
      },
      {
        for: { is: { sellsOnlyPackagedFood: true }, places: [TEXAS, WASHINGTON_STATE] },
        from: [
          { article: "exempt from food handler training", text: TX_FOOD_ANSWERS.id },
          { article: "69.06.010, unpackaged", text: WA_FOOD.id },
        ],
        words: {
          en: "Places in Texas and Washington State with only packaged food",
          es: "Lugares de Texas y del estado de Washington con comida solo empacada",
        },
      },
    ],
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
        from: [
          { article: "(a)(1)", text: CA_FOOD.id },
          { article: "Training for food handlers", text: IL_FOOD.id },
          { article: "Food handler card", text: OR_FOOD.id },
          { article: "(d)", text: TX_FOOD.id },
        ],
        kind: "says",
        limits: [{ days: 30 }],
      },
    ],
    from: [
      { article: "(a)(1)", text: CA_FOOD.id },
      { article: "(1)", text: FL_FOOD.id },
      { article: "(d)", text: TX_FOOD.id },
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
        for: { places: [CALIFORNIA, FLORIDA, OREGON] },
        from: [
          { article: "(a)(2)", text: CA_FOOD.id },
          { article: "(5)", text: FL_FOOD.id },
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
    reaches: [{ does: ["food"] }],
    starts: [NOT_READ],
    who: {
      en: "Whoever makes, serves, displays or stores food",
      es: "Quien prepara, sirve, exhibe o guarda comida",
    },
  },
  {
    again: [NOT_READ],
    except: [
      {
        for: { is: { sellsOnlyPackagedFood: true }, places: [CALIFORNIA, TEXAS] },
        from: [
          { article: "(a)", text: CA_FOOD_MANAGER.id },
          { article: "(c)", text: TX_FOOD.id },
        ],
        words: {
          en: "Places in California and Texas with only packaged food. In Texas the inspector decides it",
          es: "Lugares de California y Texas con comida solo empacada. En Texas lo decide el inspector",
        },
      },
    ],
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
    reaches: [{ does: ["food"], places: [CALIFORNIA, FLORIDA, TEXAS] }],
    starts: [NOT_READ],
    who: { en: "Whoever is in charge of the food", es: "Quien está a cargo de la comida" },
  },
];
