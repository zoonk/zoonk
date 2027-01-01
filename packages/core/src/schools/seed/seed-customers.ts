import "server-only";
import { type SchoolKind, db, eq, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { type ContractPrice } from "../../contracts/contract-terms";
import { addMonths } from "../../contracts/payment-days";
import { toSchoolSearch } from "../official-schools/official-school";
import { type MonthlyUse } from "../staff/monthly-use";
import { seedPractice } from "./seed-class-work";
import { type SeededTalk, seedHistory, seedTalks } from "./seed-office";
import { seededId } from "./seeded-ids";
import { type SeededContract } from "./write-contract";
import { type SeededSchool, writeSchool } from "./write-school";

const LATE_DAYS = 21;
const TRIAL_DAYS = 30;
const TRIAL_DAYS_LEFT = 9;
const NEW_TRIAL_DAYS_LEFT = 24;
const PAID_MONTHS = 5;

const today = getIsoDay({ now: new Date(), timeZone: "UTC" });
const inDays = (days: number) => addIsoDays({ day: today, days });

/** A year that started so many months ago and is up to date with its payments. */
export function runningYear(
  contract: Omit<SeededContract, "endsOn" | "startsOn">,
  { startedMonthsAgo = 3 }: { startedMonthsAgo?: number } = {},
): SeededContract {
  const startsOn = addMonths(inDays(-10), -startedMonthsAgo);
  const endsOn = addIsoDays({ day: addMonths(startsOn, 12), days: -1 });
  return { endsOn, paidUntil: today, startsOn, ...contract };
}

export function price(
  amount: number,
  { currency, ...how }: Pick<ContractPrice, "currency"> & Partial<ContractPrice>,
): ContractPrice {
  return { amount, currency, payEveryMonths: 1, payHow: "bankTransfer", unit: "everyone", ...how };
}

/** One somebody opened last week. */
export const RUNNING_TRIAL: SeededContract = {
  endsOn: inDays(NEW_TRIAL_DAYS_LEFT),
  plan: "schoolAndLessons",
  startsOn: inDays(NEW_TRIAL_DAYS_LEFT - TRIAL_DAYS),
};

/** A trial that ends next week. */
export const ENDING_TRIAL: SeededContract = {
  contactName: "Priya Nair",
  contactRole: "Head teacher",
  endsOn: inDays(TRIAL_DAYS_LEFT),
  people: 210,
  plan: "schoolAndLessons",
  startsOn: inDays(TRIAL_DAYS_LEFT - TRIAL_DAYS),
};

type Customer = Pick<SeededSchool, "families" | "life"> & {
  /** What there still is to read of one whose plan ended. */
  classes?: SeededSchool["classes"];
  color: string;
  contract: SeededContract;
  key: string;
  kind?: SchoolKind;
  name: string;
  place: string;
  /** Who handles its money there, and signs in to see the contract. */
  payer?: { email: string; name: readonly [string, string]; role: "finance" | "principal" };
  /** For each of its schools, or for itself. */
  schools: readonly { name: string; students: number }[];
  talks?: readonly SeededTalk[];
  timeZone: string;
};

const lateDue = inDays(-LATE_DAYS);
const lateStart = addMonths(addIsoDays({ day: lateDue, days: 1 }), -PAID_MONTHS);

const VALE_VERDE_SCHOOLS = [
  ["Escola Araucária", 318],
  ["Escola Bem-te-vi", 164],
  ["Escola Campo Alegre", 241],
  ["Escola Dona Francisca", 402],
  ["Escola Figueira", 187],
  ["Escola Girassol", 96],
  ["Escola Jacarandá", 273],
  ["Escola Lagoa Azul", 155],
  ["Escola Monte Belo", 208],
  ["Escola Nova Esperança", 344],
  ["Escola Pedra Branca", 121],
  ["Escola Recanto Feliz", 88],
  ["Escola Sabiá", 176],
  ["Escola Três Rios", 168],
] as const;

const CEDAR_VALLEY_SCHOOLS = [
  ["Aspen Elementary", 486],
  ["Birch Hill Elementary", 512],
  ["Cedar Middle School", 731],
  ["Elm Street School", 298],
  ["Fern Creek Elementary", 377],
  ["Juniper High School", 904],
  ["Larch Elementary", 341],
  ["Maple Ridge School", 265],
  ["Willow Bend School", 206],
] as const;

export const CUSTOMERS: readonly Customer[] = [
  {
    color: "#0f766e",
    contract: {
      contactEmail: "teresa.vidal@example.test",
      contactName: "Teresa Vidal",
      contactPhone: "+55 48 5550 0142",
      contactRole: "Education secretary",
      endsOn: addIsoDays({ day: addMonths(lateStart, 12), days: -1 }),
      notes: "Pays about two weeks after each invoice. Needs the service report first.",
      orderNumber: "2026NE00123",
      paidUntil: lateDue,
      people: 3000,
      plan: "schoolAndLessons",
      price: price(27_000_000, { currency: "BRL" }),
      startsOn: lateStart,
    },
    key: "seed-vale-verde",
    kind: "network",
    name: "Rede Vale Verde",
    payer: { email: "vidal@zoonk.test", name: ["Teresa", "Vidal"], role: "finance" },
    place: "BR",
    schools: VALE_VERDE_SCHOOLS.map(([name, students]) => ({ name, students })),
    timeZone: "America/Sao_Paulo",
  },
  {
    color: "#be185d",
    contract: runningYear({
      contactName: "Otávio Lins",
      contactRole: "Finance",
      people: 400,
      plan: "schoolAndLessons",
      price: price(7_200_000, { currency: "BRL", payHow: "boleto" }),
    }),
    key: "seed-sao-lucas",
    name: "Colégio São Lucas",
    place: "BR",
    schools: [{ name: "Colégio São Lucas", students: 412 }],
    timeZone: "America/Sao_Paulo",
  },
  {
    color: "#0e7490",
    contract: runningYear({
      contactName: "Marcus Webb",
      contactRole: "Superintendent's office",
      orderNumber: "PO-88120",
      people: 4200,
      plan: "school",
      price: price(3_360_000, { currency: "USD", payEveryMonths: null, payHow: "purchaseOrder" }),
    }),
    key: "seed-cedar-valley",
    kind: "network",
    name: "Cedar Valley Schools",
    place: "US",
    schools: CEDAR_VALLEY_SCHOOLS.map(([name, students]) => ({ name, students })),
    timeZone: "America/Denver",
  },
  {
    classes: [
      {
        grade: "3",
        name: "3 Fox",
        students: [
          ["Aldo", "Ferris"],
          ["Bridget", "Kane"],
          ["Cyrus", "Naderi"],
          ["Delia", "Vance"],
          ["Emmett", "Shaw"],
          ["Freda", "Lindholm"],
        ],
        subjects: ["math", "english"],
      },
      {
        grade: "4",
        name: "4 Owl",
        students: [
          ["Gita", "Prasad"],
          ["Holden", "Marsh"],
          ["Ivy", "Castellano"],
          ["Jules", "Okoro"],
          ["Keira", "Doyle"],
        ],
        subjects: ["math", "english"],
      },
    ],
    color: "#881337",
    contract: {
      contactName: "Joan Ellery",
      endsOn: inDays(-70),
      paidUntil: today,
      people: 250,
      plan: "school",
      price: price(200_000, { currency: "USD", payEveryMonths: null, payHow: "check" }),
      startsOn: inDays(-434),
    },
    families: [
      {
        children: [{ maySee: true, name: ["Bridget", "Kane"] }],
        name: ["Orla", "Kane"],
        phone: "+12125550146",
        relation: "mother",
      },
    ],
    key: "seed-maple-street",
    life: [
      { className: "3 Fox", subject: "math" },
      { className: "4 Owl", subject: "math" },
    ],
    name: "Maple Street School",
    payer: { email: "joan@zoonk.test", name: ["Joan", "Ellery"], role: "principal" },
    place: "US",
    schools: [{ name: "Maple Street School", students: 240 }],
    talks: [
      {
        about: ["Bridget", "Kane"],
        adult: ["Orla", "Kane"],
        answer: "Yes, Bridget can take them home on Friday.",
        language: "en",
        staff: ["Joan", "Ellery"],
        words: "Can Bridget keep the drawings from the art show?",
      },
    ],
    timeZone: "America/New_York",
  },
  {
    color: "#4d7c0f",
    contract: {
      contactEmail: "noel@zoonk.test",
      contactName: "Noel Abara",
      endsOn: inDays(-2),
      plan: "schoolAndLessons",
      startsOn: inDays(-1 - TRIAL_DAYS),
    },
    key: "seed-fern-lane",
    name: "Fern Lane School",
    payer: { email: "noel@zoonk.test", name: ["Noel", "Abara"], role: "principal" },
    place: "US",
    schools: [{ name: "Fern Lane School", students: 0 }],
    timeZone: "America/Chicago",
  },
];

/** What a school of this size would do in a month. The last one is this month, still going. */
function toUse(students: number, monthsAgo: number): MonthlyUse {
  const grown = Math.round(students * (1 - monthsAgo * 0.01));

  return {
    attendance: Math.round(grown * 0.7),
    messages: Math.round(grown * 1.8),
    month: addMonths(today, -monthsAgo).slice(0, "YYYY-MM".length),
    students: grown,
    work: Math.round(grown * (9 - monthsAgo)),
  };
}

/** What every customer's class practiced once. */
type Practice = Pick<Parameters<typeof seedPractice>[0], "itemIds" | "skillName">;

async function writeCustomer(
  { payer, schools, talks = [], ...customer }: Customer,
  practice: Practice,
): Promise<void> {
  const shared = {
    confirmed: true,
    place: customer.place,
    staff: [],
    timeZone: customer.timeZone,
    year: Number(today.slice(0, "YYYY".length)),
  };

  const own = {
    ...shared,
    ...customer,
    classes: customer.classes ?? [],
    staff: payer ? [payer] : [],
  };

  await writeSchool(own);
  await seedHistory(own);
  await seedTalks(own, talks);

  // Before its plan ended, for one that has classes to have done anything.
  await Promise.all(
    own.classes.map(({ name: className }) =>
      seedPractice({
        ...practice,
        className,
        daysAgo: 75,
        school: own,
        subject: "math",
        teacher: payer?.name ?? ["", ""],
      }),
    ),
  );

  const places =
    customer.kind === "network"
      ? schools.map((school) => ({ ...school, key: `${customer.key}-${school.name}` }))
      : schools.map((school) => ({ ...school, key: customer.key }));

  await Promise.all(
    places.map(async ({ key, name, students }) => {
      if (key !== customer.key) {
        await writeSchool({ ...shared, classes: [], key, name, parentKey: customer.key });
      }

      await db
        .update(tables.schools)
        .set({ monthlyUse: [0, 1, 2, 3].map((monthsAgo) => toUse(students, monthsAgo)) })
        .where(eq(tables.schools.id, seededId(key, "school")));
    }),
  );
}

const SERRA_ALTA_SCHOOLS = [
  "Escola Alto da Serra",
  "Escola Boa Vista",
  "Escola Cachoeira",
  "Escola Capão Bonito",
  "Escola Encosta",
  "Escola Flor do Campo",
  "Escola Garoa",
  "Escola Linha Nova",
  "Escola Mirante",
  "Escola Nascente",
  "Escola Pinheiral",
  "Escola Rio das Pedras",
  "Escola Santa Clara",
  "Escola Vista Alegre",
];

/** Lines of an official list, for adding a whole town at once and for checking who runs a school. */
async function writeOfficialSchools(): Promise<void> {
  const lines = [
    ...SERRA_ALTA_SCHOOLS.map((name) => ({ name, town: "Serra Alta, SC" })),
    { name: "Escola Lua Nova", town: "Porto Manso, BA" },
  ];

  await db
    .insert(tables.officialSchools)
    .values(
      lines.map(({ name, town }, index) => ({
        authority: "Seed",
        email: "secretaria@example.test",
        id: seededId("seed-official", name),
        isPublic: true,
        name,
        number: String(42_000_000 + index),
        phone: "+55 73 5550 0119",
        place: "BR",
        searchName: toSchoolSearch(name, town),
        town,
      })),
    )
    .onConflictDoNothing();
}

/** A school whose principal says they answer for its records, and nobody called to check yet. */
async function writeWaitingSchool(): Promise<void> {
  const key = "seed-lua-nova";

  const id = await writeSchool({
    classes: [],
    color: "#4338ca",
    confirmed: false,
    contract: null,
    key,
    name: "Escola Lua Nova",
    place: "BR",
    staff: [],
    timeZone: "America/Bahia",
    year: Number(today.slice(0, "YYYY".length)),
  });

  await db
    .update(tables.schools)
    .set({ officialSchoolId: seededId("seed-official", "Escola Lua Nova") })
    .where(eq(tables.schools.id, id));

  await db
    .insert(tables.schoolAgreements)
    .values({
      acceptedAs: "Diretora",
      acceptedAt: new Date(`${inDays(-2)}T13:20:00Z`),
      acceptedById: seededId(key, "person"),
      acceptedByName: "Beatriz Nunes",
      createdAt: new Date(`${inDays(-2)}T13:20:00Z`),
      id: seededId(key, "agreement"),
      schoolId: id,
      version: "2026-12",
    })
    .onConflictDoNothing();
}

/** What our team would find in Admin: somebody asking, somebody late, somebody ending. */
export async function seedCustomers({ itemIds, skillName }: Practice): Promise<void> {
  await writeOfficialSchools();

  await Promise.all([
    writeWaitingSchool(),
    ...CUSTOMERS.map((one) => writeCustomer(one, { itemIds, skillName })),
  ]);

  await db
    .insert(tables.organizationContracts)
    .values({
      askedFor: "Rede Serra Alta\n14 schools, about 1,200 students",
      contactEmail: "helena.prates@example.test",
      contactName: "Helena Prates",
      contactPhone: "+55 49 5550 0177",
      contactRole: "Education secretary",
      createdAt: new Date(`${inDays(-1)}T17:05:00Z`),
      id: seededId("seed-serra-alta", "contract"),
      product: "schools",
    })
    .onConflictDoNothing();
}
