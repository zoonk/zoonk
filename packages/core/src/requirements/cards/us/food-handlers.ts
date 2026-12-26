import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { FOOD_LEAVES_OUT, foodHandlerGroups } from "./food-handlers-groups";
import { CALIFORNIA, FLORIDA, ILLINOIS, OREGON, TEXAS, WASHINGTON_STATE } from "./places";
import { CA_FOOD, CA_FOOD_MANAGER } from "./texts/california-customers";
import { FL_FOOD, FL_FOOD_MANAGER, TX_FOOD, TX_FOOD_ANSWERS } from "./texts/south";
import { WA_FOOD } from "./texts/washington";
import { IL_FOOD, OR_FOOD } from "./texts/west-and-midwest";

export const usFoodHandlers: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [
        { article: "(b)(3)", text: CA_FOOD.id },
        { article: "(1)", text: FL_FOOD.id },
        { article: "Training for food handlers", text: IL_FOOD.id },
        { article: "Food handler card", text: OR_FOOD.id },
        { article: "(d)", text: TX_FOOD.id },
        { article: "69.06.010", text: WA_FOOD.id },
      ],
      id: "course",
      words: {
        en: "Handling food safely: clean hands, right temperatures, no mixing of raw and cooked, and allergies",
        es: "Manejar alimentos sin riesgo: manos limpias, temperaturas correctas, no mezclar crudo y cocido, y alergias",
      },
    },
    {
      by: "person",
      for: { places: [CALIFORNIA] },
      from: [{ article: "(b)(3)", text: CA_FOOD.id }],
      id: "handlers-exam",
      who: { en: "The course’s school", es: "La escuela del curso" },
      words: { en: "The exam at the end of that course", es: "El examen al final de ese curso" },
    },
    {
      by: "company",
      for: { places: [CALIFORNIA] },
      from: [{ article: "(i)", text: CA_FOOD.id }],
      id: "pay",
      todo: {
        en: "Pay for the course and the time it takes",
        es: "Pagar el curso y el tiempo que toma",
      },
      words: {
        en: "The course and the exam in paid time, with no other work meanwhile, and what they cost paid by you",
        es: "El curso y el examen en tiempo pagado, sin otro trabajo mientras tanto, y su costo a tu cargo",
      },
    },
    {
      by: "person",
      for: { places: [WASHINGTON_STATE] },
      from: [{ article: "69.06.050", text: WA_FOOD.id }],
      id: "before-the-card",
      who: { en: "Somebody at the company", es: "Alguien de la empresa" },
      words: {
        en: "Until they have the card, how to handle food safely, said before the first day",
        es: "Hasta que tenga la tarjeta, cómo manejar alimentos sin riesgo, explicado antes del primer día",
      },
    },
    {
      by: "person",
      for: { groups: ["food-managers"] },
      from: [
        { article: "(a)", text: CA_FOOD_MANAGER.id },
        { article: "509.039", text: FL_FOOD_MANAGER.id },
        { article: "(b)", text: TX_FOOD.id },
      ],
      id: "manager",
      who: { en: "A certifier the state accepts", es: "Una entidad que el estado acepta" },
      words: {
        en: "The food safety exam for managers",
        es: "El examen de seguridad alimentaria para gerentes",
      },
    },
    {
      by: "company",
      for: { places: [WASHINGTON_STATE] },
      from: [{ article: "69.06.050, on file", text: WA_FOOD.id }],
      id: "said-before",
      todo: {
        en: "Note who was told, before their first day",
        es: "Anotar a quién se lo explicaste, antes de su primer día",
      },
      words: {
        en: "A note, kept on file, that each person was told how to handle food before they started",
        es: "Una nota, guardada en el expediente, de que cada persona recibió esa explicación antes de empezar",
      },
    },
    {
      by: "company",
      from: [
        { article: "(g)", text: CA_FOOD_MANAGER.id },
        { article: "(6)(a)", text: FL_FOOD.id },
        { article: "(6)(b)", text: FL_FOOD.id },
        { article: "509.039", text: FL_FOOD_MANAGER.id },
        { article: "(e)", text: TX_FOOD.id },
        { article: "(a)", text: TX_FOOD.id },
      ],
      id: "cards",
      todo: { en: "Keep everybody’s card", es: "Guardar la tarjeta de cada persona" },
      words: {
        en: "Everybody’s card or certificate, ready for an inspection. In Florida, a company that trains its people itself, with a program the state approved, needs no cards",
        es: "La tarjeta o el certificado de cada persona, a mano para una inspección. En Florida, la empresa que capacita a su gente con un programa propio aprobado por el estado no necesita tarjetas",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: foodHandlerGroups,
  id: "us-food-handlers",
  languages: ["es"],
  name: { en: "Food safety", es: "Seguridad de los alimentos" },
  online: [
    {
      for: { places: [CALIFORNIA] },
      from: [
        { article: "(b)(2)", text: CA_FOOD.id },
        { article: "(c)", text: CA_FOOD.id },
      ],
      kind: "says",
      words: {
        en: "Yes, from a provider the state accepts, since it’s their card that counts.",
        es: "Sí, con un proveedor que el estado acepta, porque lo que cuenta es su tarjeta.",
      },
    },
    NOT_READ,
  ],
  places: [CALIFORNIA, FLORIDA, ILLINOIS, OREGON, TEXAS, WASHINGTON_STATE],
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: ["personName", "date"],
        for: { places: [FLORIDA] },
        from: [
          { article: "(5), proof", text: FL_FOOD.id },
          { article: "(6)(a)", text: FL_FOOD.id },
          { article: "509.039", text: FL_FOOD_MANAGER.id },
        ],
        kind: "says",
        words: {
          en: "Each person’s name, date of birth, the day of the training and which program it was, and the managers’ certificates.",
          es: "El nombre y la fecha de nacimiento de cada persona, el día y el programa de la capacitación, y los certificados de los gerentes.",
        },
      },
      {
        fields: [],
        for: { places: [TEXAS] },
        from: [
          { article: "(a)", text: TX_FOOD.id },
          { article: "(e)", text: TX_FOOD.id },
        ],
        kind: "says",
        words: {
          en: "Everybody’s certificate at the place, and the manager’s on the wall where customers see it.",
          es: "El certificado de cada persona en el lugar, y el del gerente en la pared, a la vista de los clientes.",
        },
      },
      {
        fields: [],
        for: { places: [CALIFORNIA, ILLINOIS] },
        from: [
          { article: "(g)", text: CA_FOOD_MANAGER.id },
          { article: "Training for food handlers", text: IL_FOOD.id },
        ],
        kind: "says",
        words: {
          en: "Everybody’s card or certificate, where an inspector can see it.",
          es: "La tarjeta o el certificado de cada persona, donde un inspector pueda verlo.",
        },
      },
      NOT_READ,
    ],
  },
  subject: "food",
  texts: [
    CA_FOOD,
    CA_FOOD_MANAGER,
    FL_FOOD,
    FL_FOOD_MANAGER,
    IL_FOOD,
    OR_FOOD,
    TX_FOOD,
    TX_FOOD_ANSWERS,
    WA_FOOD,
  ],
  who: {
    from: [
      { article: "(a)(1)", text: CA_FOOD.id },
      { article: "(e)", text: CA_FOOD.id },
      { article: "(a)", text: CA_FOOD_MANAGER.id },
      { article: "(1)", text: FL_FOOD.id },
      { article: "Training for food handlers", text: IL_FOOD.id },
      { article: "Food handler card", text: OR_FOOD.id },
      { article: "(d)", text: TX_FOOD.id },
      { article: "(c)", text: TX_FOOD.id },
      { article: "exempt from food handler training", text: TX_FOOD_ANSWERS.id },
      { article: "69.06.010, unpackaged", text: WA_FOOD.id },
    ],
    leavesOut: FOOD_LEAVES_OUT,
    words: {
      en: "Places that make, serve, display or store food in California, Florida, Illinois, Oregon, Texas and Washington State. In California the staff’s card isn’t for grocery stores, clinics or school kitchens, and the manager’s is only where food isn’t already packaged. Texas and Washington leave out places with only packaged food. Some counties have a card of their own.",
      es: "Lugares que preparan, sirven, exhiben o guardan comida en California, Florida, Illinois, Oregon, Texas y el estado de Washington. En California la tarjeta del personal no es para supermercados, clínicas ni cocinas de escuelas, y la del gerente es solo donde la comida no viene empacada. Texas y Washington dejan fuera a los lugares con comida solo empacada. Algunos condados tienen su propia tarjeta.",
    },
  },
  work: ["food"],
});
