import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { foodHandlerGroups } from "./food-handlers-groups";
import { CALIFORNIA, FLORIDA, ILLINOIS, OREGON, TEXAS, WASHINGTON_STATE } from "./places";
import { CA_FOOD, CA_FOOD_MANAGER, CA_FOOD_WHO } from "./texts/california-customers";
import { FL_FOOD, FL_FOOD_MANAGER, TX_FOOD, TX_FOOD_ANSWERS } from "./texts/south";
import { WA_FOOD } from "./texts/washington";
import { IL_FOOD, IL_FOOD_ANSWERS, OR_FOOD } from "./texts/west-and-midwest";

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
      for: { groups: ["handlers"], places: [CALIFORNIA] },
      from: [{ article: "(b)(3)", text: CA_FOOD.id }],
      id: "handlers-exam",
      who: { en: "The course’s school", es: "La escuela del curso" },
      words: { en: "The exam at the end of that course", es: "El examen al final de ese curso" },
    },
    {
      by: "company",
      for: { groups: ["handlers"], places: [CALIFORNIA] },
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
        en: "Note who was told how, before starting without a card",
        es: "Anotar a quién se lo explicaste, si empieza sin tarjeta",
      },
      words: {
        en: "For whoever starts without the card, a note on file that they were told how to handle food first",
        es: "Para quien empieza sin la tarjeta, una nota en el expediente de que antes recibió esa explicación",
      },
    },
    {
      by: "company",
      for: { places: [CALIFORNIA, FLORIDA, ILLINOIS, TEXAS] },
      from: [
        { article: "(g)", text: CA_FOOD_MANAGER.id },
        { article: "(5), proof", text: FL_FOOD.id },
        { article: "Proof of training", text: IL_FOOD_ANSWERS.id },
        { article: "509.039", text: FL_FOOD_MANAGER.id },
        { article: "(e)", text: TX_FOOD.id },
        { article: "(a)", text: TX_FOOD.id },
      ],
      id: "cards",
      todo: {
        en: "Keep proof of each person’s training",
        es: "Guardar constancia de la capacitación de cada persona",
      },
      words: {
        en: "Proof of each person’s training, ready for an inspection",
        es: "Constancia de la capacitación de cada persona, a mano para una inspección",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: foodHandlerGroups,
  id: "us-food-handlers",
  inPlace: [
    {
      place: CALIFORNIA,
      who: {
        en: "Restaurants, cafes and others that make, serve or store food. Some have rules of their own, such as grocery stores, clinics, school kitchens, stands at fairs, and places where all the food comes packaged or can’t spoil. Some counties have a card of their own.",
        es: "Restaurantes, cafés y otros que preparan, sirven o guardan comida. Algunos tienen sus propias normas, como supermercados, clínicas, cocinas de escuelas, puestos de feria, y lugares donde toda la comida viene empacada o no se echa a perder. Algunos condados tienen su propia tarjeta.",
      },
    },
    { place: FLORIDA, who: { en: "Restaurants and cafes.", es: "Restaurantes y cafés." } },
    {
      place: ILLINOIS,
      who: {
        en: "Restaurants, cafes and others that make, serve or store food. Food stores, their deli too, and stands at fairs have rules of their own.",
        es: "Restaurantes, cafés y otros que preparan, sirven o guardan comida. Las tiendas de comida, también su mostrador de comida preparada, y los puestos de feria tienen sus propias normas.",
      },
    },
    { place: OREGON, who: { en: "Restaurants and cafes.", es: "Restaurantes y cafés." } },
    {
      place: TEXAS,
      who: {
        en: "Restaurants, cafes and others that make, serve or store food. Stands at fairs, and places where all the food comes packaged or can’t spoil, have rules of their own.",
        es: "Restaurantes, cafés y otros que preparan, sirven o guardan comida. Los puestos de feria, y los lugares donde toda la comida viene empacada o no se echa a perder, tienen sus propias normas.",
      },
    },
    {
      place: WASHINGTON_STATE,
      who: {
        en: "Restaurants, cafes and others whose people handle unpackaged food. Stands at fairs have a rule of their own.",
        es: "Restaurantes, cafés y otros cuyo personal maneja comida sin empacar. Los puestos de feria tienen su propia norma.",
      },
    },
  ],
  languages: ["es"],
  name: { en: "Food safety", es: "Seguridad de los alimentos" },
  online: [
    {
      for: { places: [CALIFORNIA, TEXAS] },
      from: [
        { article: "(b)(2)", text: CA_FOOD.id },
        { article: "(c)", text: CA_FOOD.id },
        { article: "(d)", text: TX_FOOD.id },
        { article: "accredited, online", text: TX_FOOD_ANSWERS.id },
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
          { article: "Proof of training", text: IL_FOOD_ANSWERS.id },
        ],
        kind: "says",
        words: {
          en: "Proof of each person’s training, where an inspector can see it.",
          es: "Constancia de la capacitación de cada persona, donde un inspector pueda verla.",
        },
      },
      {
        fields: [],
        for: { places: [WASHINGTON_STATE] },
        from: [{ article: "69.06.010, kept", text: WA_FOOD.id }],
        kind: "says",
        words: {
          en: "Everybody’s card, on file with you or carried by them, ready for an inspection.",
          es: "La tarjeta de cada persona, en tu archivo o con ella, a mano para una inspección.",
        },
      },
      NOT_READ,
    ],
  },
  subject: "food",
  texts: [
    CA_FOOD,
    CA_FOOD_MANAGER,
    CA_FOOD_WHO,
    FL_FOOD,
    FL_FOOD_MANAGER,
    IL_FOOD,
    IL_FOOD_ANSWERS,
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
      { article: "(b) and (c)", text: CA_FOOD_MANAGER.id },
      { article: "(1)", text: FL_FOOD.id },
      { article: "How long is the certificate valid?", text: IL_FOOD_ANSWERS.id },
      { article: "Temporary events", text: IL_FOOD_ANSWERS.id },
      { article: "Food handler card", text: OR_FOOD.id },
      { article: "(c)", text: TX_FOOD.id },
      { article: "(d)", text: TX_FOOD.id },
      { article: "exempt from food handler training", text: TX_FOOD_ANSWERS.id },
      { article: "69.06.045", text: WA_FOOD.id },
      { article: "69.06.010, unpackaged", text: WA_FOOD.id },
    ],
    words: {
      en: "Restaurants, cafes and others that make, serve or store food in California, Florida, Illinois, Oregon, Texas and Washington State. Some have rules of their own: grocery stores, clinics, school kitchens, stands at fairs, and places where all the food comes packaged or can’t spoil. Some counties have a card of their own.",
      es: "Restaurantes, cafés y otros que preparan, sirven o guardan comida en California, Florida, Illinois, Oregon, Texas y el estado de Washington. Algunos tienen sus propias normas: supermercados, clínicas, cocinas de escuelas, puestos de feria, y lugares donde toda la comida viene empacada o no se echa a perder. Algunos condados tienen su propia tarjeta.",
    },
  },
  work: ["food"],
});
