import "server-only";
import { db, foundRow, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { countSchoolsUse } from "../staff/count-school-use";
import { VELDORA_RULES } from "./invented-rules";
import { seedClassLesson } from "./seed-class-lesson";
import { seedClassTest } from "./seed-class-test";
import { seedClassWork, seedPractice } from "./seed-class-work";
import { seedClassWriting } from "./seed-class-writing";
import { type SeededClassYear, seedClassYear } from "./seed-class-year";
import {
  CUSTOMERS,
  ENDING_TRIAL,
  RUNNING_TRIAL,
  price,
  runningYear,
  seedCustomers,
} from "./seed-customers";
import { seedEarlyWriting } from "./seed-early-writing";
import { seedExam } from "./seed-exam";
import { seedFamilies } from "./seed-families";
import { seedGradedTexts } from "./seed-graded-texts";
import { seedHandIns } from "./seed-hand-ins";
import { seedHeardLessons } from "./seed-heard-lessons";
import { type SeededTalk, seedHistory, seedSteps, seedTalks } from "./seed-office";
import { seedPaths } from "./seed-paths";
import { seedPictures } from "./seed-pictures";
import { type SeededRound, seedRound } from "./seed-rounds";
import { seedSpanish } from "./seed-spanish";
import { listTownClasses, seedTown, tallySeeded } from "./seed-town";
import { seedTownList } from "./seed-town-list";
import { seedTraining } from "./seed-training";
import { seedUnits } from "./seed-units";
import { LARKFIELD, seedUniversity } from "./seed-university";
import { seedWritingTasks } from "./seed-writing-tasks";
import { seededId } from "./seeded-ids";
import {
  type SeededAdult,
  type SeededFamily,
  type SeededSchool,
  writeSchool,
} from "./write-school";
import { type SeededTeaching, leaveClasses, seedCurricula, writeTeaching } from "./write-teaching";

const at9 = (day: number) => ({ day, ends: "09:50", starts: "09:00" });
const at11 = (day: number) => ({ day, ends: "11:20", starts: "10:30" });
const MATH_AT_JARDIM = [at9(1), at9(2), at11(4)];

const SPRING_YEAR = 2026;
const AUTUMN_YEAR = 2026;

const at = (name: string) => `${name}@zoonk.test`;

/** One person of every kind works here, so each role can be signed in to. */
const RIVERBEND: SeededSchool = {
  classes: [
    {
      grade: "6",
      name: "6A",
      room: ["projector", "tablets"],
      students: [
        ["Ava", "Moss"],
        ["Ben", "Ito"],
        ["Caleb", "Reid"],
        ["Daisy", "Romero"],
        ["Elena", "Voss"],
        ["Farah", "Haddad"],
        ["Gus", "Nolan"],
        ["Hazel", "Quinn"],
        ["Isaac", "Boone"],
        ["Jonah", "Pike"],
        ["Kira", "Lund"],
        ["Leo", "Marsh"],
        ["Mina", "Cho"],
        ["Noah", "Reyes"],
        ["Omar", "Saleh"],
        ["Yusuf", "Demir"],
        ["Amara", "Osei"],
        ["Diego", "Fuentes"],
        ["Freya", "Holm"],
        ["Imani", "Brooks"],
        ["Lucas", "Tran"],
        ["Nora", "Feld"],
        ["Priya", "Rao"],
        ["Rafael", "Costa"],
        ["Stella", "Wynn"],
        ["Theo", "Marsh"],
      ],
      subjects: ["math", "english", "science"],
    },
    {
      grade: "7",
      name: "7B",
      students: [
        ["Pia", "Kowal"],
        ["Quentin", "Shaw"],
        ["Rosa", "Medina"],
        ["Silas", "Greer"],
        ["Tara", "Bloom"],
      ],
      subjects: ["math"],
    },
    {
      grade: "1",
      name: "1A",
      room: ["projector", "tablets"],
      students: [
        ["Arlo", "Finch"],
        ["Bea", "Santos"],
        ["Kofi", "Mensah"],
        ["Lila", "Novak"],
        ["Tess", "Hale"],
      ],
      subjects: ["math"],
    },
    {
      grade: "1",
      name: "1B",
      students: [
        ["Abel", "Tesfaye"],
        ["Bea", "Lindqvist"],
        ["Cora", "Nakamura"],
        ["Dario", "Bianchi"],
        ["Ellis", "Grant"],
        ["Fatima", "Zahra"],
        ["Gia", "Romano"],
        ["Hugo", "Prescott"],
        ["Ines", "Duarte"],
        ["Jude", "Okonkwo"],
        ["Kai", "Whitaker"],
        ["Lila", "Banerjee"],
        ["Max", "Moss"],
        ["Nell", "Sorensen"],
        ["Oscar", "Pham"],
        ["Penny", "Alcott"],
        ["Reza", "Karimi"],
        ["Sadie", "Kowalczyk"],
        ["Tomas", "Novak"],
        ["Uma", "Venkataraman"],
        ["Vera", "Montgomery"],
        ["Wes", "Carter"],
        ["Zoe", "Papadopoulos"],
      ],
      subjects: ["english", "math"],
    },
  ],
  color: "#1d4ed8",
  confirmed: true,
  // It pays by card.
  contract: null,
  families: [
    {
      children: [
        { maySee: true, name: ["Ava", "Moss"] },
        { maySee: true, name: ["Max", "Moss"] },
      ],
      email: at("jill"),
      name: ["Jill", "Moss"],
      relation: "mother",
    },
    {
      children: [{ maySee: false, name: ["Ava", "Moss"] }],
      email: at("frank"),
      name: ["Frank", "Moss"],
      relation: "father",
    },
    {
      children: [{ maySee: true, name: ["Omar", "Saleh"] }],
      name: ["Tariq", "Saleh"],
      phone: "+15035550143",
      relation: "grandfather",
    },
    {
      children: [{ maySee: true, name: ["Tara", "Bloom"] }],
      email: at("nell"),
      name: ["Nell", "Bloom"],
      phone: "+15035550144",
      relation: "mother",
    },
    {
      children: [{ maySee: true, name: ["Kofi", "Mensah"] }],
      name: ["Abena", "Mensah"],
      phone: "+15035550145",
      relation: "mother",
    },
  ],
  help: { "6": "on", "7": "on" },
  key: "seed-riverbend",
  life: [
    {
      alert: {
        kind: "allergy",
        name: ["Ben", "Ito"],
        words: "Peanuts. EpiPen in the office, top drawer.",
      },
      className: "6A",
      subject: "math",
    },
    { className: "7B", hasMarks: false, subject: "math" },
  ],
  name: "Riverbend School",
  place: "US-OR",
  staff: [
    { email: at("dana"), name: ["Dana", "Cole"], role: "principal" },
    { email: at("cora"), name: ["Cora", "Bell"], role: "coordinator" },
    { email: at("rita"), name: ["Rita", "Alvarez"], role: "office" },
    { email: at("nadia"), name: ["Nadia", "Yoon"], role: "counselor", room: "Room 12" },
    { email: at("fay"), name: ["Fay", "Ortiz"], role: "finance" },
    { email: at("grace"), name: ["Grace", "Lin"], place: { inClass: "6A" }, role: "teacher" },
    {
      email: at("theo"),
      name: ["Theo", "Park"],
      place: { inClass: "7B", subject: "math" },
      role: "teacher",
    },
    { email: at("hope"), name: ["Hope", "Adler"], place: { inClass: "1B" }, role: "teacher" },
    { email: at("sam"), name: ["Sam", "Weiss"], place: { inClass: "6A" }, role: "substitute" },
    { email: at("june"), name: ["June", "Abbott"], place: { inClass: "1A" }, role: "teacher" },
  ],
  timeZone: "America/Los_Angeles",
  tools: ["handwriting", "readAloud", "writing"],
  year: AUTUMN_YEAR,
};

const JARDIM: SeededSchool = {
  classes: [
    {
      grade: "6",
      hours: { math: MATH_AT_JARDIM },
      name: "6º A",
      room: ["phone"],
      students: [
        ["Alice", "Moura"],
        ["Bento", "Falcão"],
        ["Cauã", "Pires"],
        ["Débora", "Sá"],
        ["Enzo", "Varela"],
        ["Flora", "Antunes"],
        ["Heitor", "Lobo"],
        ["Íris", "Camargo"],
        ["Joana", "Teles"],
        ["Lia", "Fontes"],
        ["Manuela", "Prates"],
        ["Nicolas", "Bueno"],
        ["Olívia", "Serpa"],
        ["Pedro", "Valadares"],
        ["Quésia", "Lemos"],
        ["Ravi", "Couto"],
        ["Samuel", "Peçanha"],
        ["Tainá", "Moreira"],
        ["Ulisses", "Braga"],
        ["Valentina", "Rios"],
        ["Wesley", "Fagundes"],
        ["Yara", "Nogueira"],
        ["Zeca", "Paiva"],
        ["Arthur", "Teixeira"],
        ["Beatriz", "Muniz"],
        ["Caio", "Sarmento"],
        ["Davi", "Esteves"],
        ["Esther", "Vidal"],
        ["Gael", "Torquato"],
        ["Helena", "Dantas"],
        ["Igor", "Meireles"],
        ["Júlia", "Carvalhal"],
      ],
      subjects: ["math", "portuguese", "science", "history", "computing"],
    },
    {
      grade: "9",
      name: "9º A",
      students: [
        ["Ágata", "Brandão"],
        ["Breno", "Cardim"],
        ["Clara", "Duarte"],
        ["Diogo", "Espíndola"],
        ["Elisa", "Furtado"],
        ["Fábio", "Guerra"],
        ["Gabi", "Holanda"],
        ["Hugo", "Itaparica"],
        ["Isis", "Junqueira"],
        ["João", "Lacerda"],
        ["Kauê", "Magalhães"],
        ["Lívia", "Neves"],
      ],
      subjects: ["math", "portuguese"],
    },
    {
      grade: "EM3",
      name: "3ª série A",
      students: [
        ["Aline", "Peixoto"],
        ["Bruno", "Quintela"],
        ["Cecília", "Ramalho"],
        ["Danilo", "Saraiva"],
        ["Emília", "Tavares"],
        ["Felipe", "Uchoa"],
        ["Giovana", "Vasques"],
        ["Henrique", "Xavier"],
        ["Ingrid", "Zanetti"],
        ["Jonas", "Abrantes"],
      ],
      subjects: ["math"],
    },
  ],
  color: "#0e7fb8",
  confirmed: true,
  contract: runningYear({
    contactName: "Sandra Prado",
    contactRole: "Diretora",
    people: 320,
    plan: "schoolAndLessons",
    price: price(5_760_000, { currency: "BRL", payHow: "pix" }),
  }),
  families: [
    {
      children: [{ maySee: true, name: ["Lia", "Fontes"] }],
      email: at("celia"),
      name: ["Célia", "Fontes"],
      relation: "mother",
    },
    {
      children: [{ maySee: true, name: ["Davi", "Esteves"] }],
      email: at("nilza"),
      name: ["Nilza", "Esteves"],
      relation: "mother",
    },
    {
      children: [{ maySee: true, name: ["Clara", "Duarte"] }],
      email: at("rui"),
      name: ["Rui", "Duarte"],
      phone: "+5511955550141",
      relation: "father",
    },
  ],
  key: "seed-jardim",
  life: [
    {
      alert: {
        kind: "allergy",
        name: ["Joana", "Teles"],
        words: "Alergia a camarão. O remédio está na mochila.",
      },
      className: "6º A",
      hasMarks: false,
      subject: "math",
    },
    { className: "9º A", hasMarks: false, subject: "math" },
    { className: "3ª série A", hasMarks: false, subject: "math" },
  ],
  name: "Escola Jardim das Águas",
  place: "BR",
  staff: [
    { email: at("sandra"), name: ["Sandra", "Prado"], role: "principal" },
    { email: at("ivo"), name: ["Ivo", "Sampaio"], role: "counselor" },
    {
      email: at("marina"),
      name: ["Marina", "Alves"],
      place: { inClass: "6º A", subject: "math" },
      role: "teacher",
    },
    // The classes that sit an official exam this year.
    {
      email: at("caetano"),
      name: ["Caetano", "Mello"],
      place: { inClass: "9º A" },
      role: "teacher",
    },
    {
      email: at("caetano"),
      name: ["Caetano", "Mello"],
      place: { inClass: "3ª série A", subject: "math" },
      role: "teacher",
    },
  ],
  timeZone: "America/Sao_Paulo",
  year: SPRING_YEAR,
};

const today = getIsoDay({ now: new Date(), timeZone: "America/Sao_Paulo" });
const inDays = (days: number) => addIsoDays({ day: today, days });

/** How many days to come have a class and its attendance, for a copy opened after the day it was made. */
const DAYS_AHEAD = 14;

/**
 * A town is opened to see how its schools are today, so its year is on whatever day this runs, a Sunday or a
 * holiday too: nobody asks anything of a school on a day without classes.
 */
const TOWN_YEAR = {
  dates: { ends: inDays(75), starts: inDays(-240) },
  makeUpDays: Array.from({ length: DAYS_AHEAD + 1 }, (_, index) => inDays(index)),
} as const;

/** Classes with an ordinary attendance every day, today's too. */
const everyDay = (...classNames: string[]) =>
  classNames.map((className) => ({
    ahead: DAYS_AHEAD,
    className,
    hasMarks: false as const,
    subject: "math",
  }));

const TOWN: SeededSchool = {
  classes: [],
  color: "#b45309",
  confirmed: true,
  contract: runningYear({
    contactName: "Nair Bastos",
    contactRole: "Secretaria de Educação",
    people: 700,
    plan: "schoolAndLessons",
    price: price(6_300_000, { currency: "BRL" }),
  }),
  key: "seed-serra-clara",
  kind: "network",
  name: "Serra Clara",
  place: "BR",
  staff: [
    { email: at("nair"), name: ["Nair", "Bastos"], place: { network: true }, role: "townOffice" },
  ],
  timeZone: "America/Sao_Paulo",
  year: SPRING_YEAR,
};

/** Schools of the town, each with a class in every grade the town gives its tests to. */
const TOWN_SCHOOLS = (
  [
    {
      color: "#0f766e",
      name: "Escola Boa Vista",
      principal: { email: at("prado"), name: ["Célia", "Prado"], phone: "+554835550161" },
      sizes: [21, 24, 19],
      takes: ["5º A", "6º A", "7º A"],
      teachers: [
        ["Helder", "Amorim"],
        ["Tânia", "Correia"],
        ["Jonas", "Pimenta"],
      ],
    },
    {
      color: "#7c3aed",
      name: "Escola Monte Alto",
      principal: { email: at("santana"), name: ["Ivo", "Santana"], phone: "+554835550162" },
      sizes: [9, 10, 9],
      takes: ["5º A", "6º A"],
      teachers: [
        ["Silvana", "Dutra"],
        ["Wagner", "Boaventura"],
        ["Olga", "Meireles"],
      ],
    },
    {
      // Nobody there takes attendance, so its town's office always has one school to ask.
      color: "#be123c",
      name: "Escola Porto Novo",
      principal: { email: at("teles"), name: ["Rosana", "Teles"], phone: "+554835550163" },
      sizes: [16, 14, 18],
      takes: [],
      teachers: [
        ["Ademir", "Falcone"],
        ["Yara", "Sepúlveda"],
        ["Caio", "Lessa"],
      ],
    },
  ] as const
).map(({ color, name, principal, sizes, takes, teachers }): SeededSchool => {
  const key = `seed-${name.toLowerCase().replaceAll(" ", "-")}`;
  const classes = listTownClasses(key, sizes);
  const students = classes.flatMap((one) => one.students);

  return {
    ...TOWN_YEAR,
    classes,
    color,
    confirmed: true,
    families: students
      .slice(0, 1)
      .map((child) => ({
        children: [{ maySee: true, name: child }],
        name: ["Neusa", child[1]],
        phone: "+554895555015",
        relation: "mother",
      })),
    key,
    life: everyDay(...takes),
    name,
    parentKey: TOWN.key,
    place: "BR",
    staff: [
      { ...principal, role: "principal" },
      ...classes.map(({ name: inClass }, index) => ({
        name: teachers[index] ?? principal.name,
        place: { inClass },
        role: "teacher" as const,
      })),
    ],
    timeZone: "America/Sao_Paulo",
    year: SPRING_YEAR,
  };
});

/** Its principal was invited and never came in, and nobody brought its students. */
const LINHA_NOVA: SeededSchool = {
  ...TOWN_YEAR,
  classes: [],
  color: "#475569",
  confirmed: true,
  key: "seed-linha-nova",
  name: "Escola Linha Nova",
  parentKey: TOWN.key,
  place: "BR",
  staff: [{ name: ["Dirce", "Fagundes"], phone: "+554835550164", role: "principal" }],
  timeZone: "America/Sao_Paulo",
  year: SPRING_YEAR,
};

/** On its own, and its town asked for it: nobody answered yet. */
const MORRO_AZUL: SeededSchool = {
  classes: [],
  color: "#1d4ed8",
  confirmed: false,
  contract: RUNNING_TRIAL,
  key: "seed-morro-azul",
  name: "Escola Morro Azul",
  place: "BR",
  staff: [{ email: at("morais"), name: ["Lívia", "Morais"], role: "principal" }],
  timeZone: "America/Sao_Paulo",
  year: SPRING_YEAR,
};

const IPE: SeededSchool = {
  ...TOWN_YEAR,
  classes: [
    {
      grade: "7",
      name: "7º B",
      students: [
        ["Miguel", "Arantes"],
        ["Nina", "Barros"],
        ["Otávio", "Rezende"],
        ["Rute", "Viana"],
      ],
      subjects: ["math"],
    },
    {
      grade: "1",
      name: "1º B",
      students: [
        ["Agatha", "Ferraz"],
        ["Benjamim", "Rocha"],
        ["Clarice", "Nunes"],
        ["Danilo", "Xavier"],
        ["Eloá", "Pacheco"],
        ["Francisco", "Leme"],
        ["Giovana", "Assis"],
        ["Heloísa", "Macedo"],
        ["Iago", "Portela"],
      ],
      subjects: ["portuguese"],
    },
    {
      grade: "6",
      name: "6º A",
      students: [
        ["Aline", "Teles"],
        ["Bento", "Cardim"],
        ["Clarice", "Mota"],
        ["Davi", "Sarmento"],
        ["Elisa", "Prado"],
        ["Heitor", "Lopes"],
      ],
      subjects: ["math"],
    },
  ],
  color: "#ca8a04",
  confirmed: false,
  families: [
    {
      children: [{ maySee: true, name: ["Miguel", "Arantes"] }],
      email: at("edna"),
      name: ["Edna", "Arantes"],
      phone: "+5548955550142",
      relation: "mother",
    },
  ],
  key: "seed-ipe",
  life: everyDay("1º B", "6º A", "7º B"),
  name: "Escola Ipê Amarelo",
  parentKey: TOWN.key,
  place: "BR",
  staff: [
    { email: at("beto"), name: ["Beto", "Lacerda"], phone: "+554835550165", role: "principal" },
    {
      email: at("marina"),
      name: ["Marina", "Alves"],
      place: { inClass: "7º B", subject: "math" },
      role: "teacher",
    },
    { name: ["Dora", "Viegas"], place: { inClass: "1º B" }, role: "teacher" },
    { name: ["Nelson", "Aguiar"], place: { inClass: "6º A" }, role: "teacher" },
    { name: ["Iara", "Moutinho"], role: "counselor" },
  ],
  timeZone: "America/Sao_Paulo",
  year: SPRING_YEAR,
};

const RIO_MANSO: SeededSchool = {
  ...TOWN_YEAR,
  classes: [
    {
      grade: "3",
      name: "3º A",
      students: [
        ["Sofia", "Alves"],
        ["Tomás", "Queiroz"],
        ["Vitória", "Neri"],
      ],
      subjects: ["math", "portuguese"],
    },
    {
      grade: "1",
      name: "1º A",
      students: [
        ["Aline", "Cordeiro"],
        ["Bernardo", "Luz"],
        ["Cecília", "Matos"],
        ["Dandara", "Reis"],
        ["Enrico", "Palma"],
        ["Fernanda", "Goulart"],
        ["Gustavo", "Mourão"],
        ["Isadora", "Vale"],
        ["João Pedro", "Siqueira"],
        ["Kauã", "Barreto"],
        ["Luíza", "Teles"],
        ["Maria Eduarda", "Campos"],
      ],
      subjects: ["portuguese", "math"],
    },
    {
      grade: "6",
      name: "6º A",
      students: [
        ["Iara", "Fontes"],
        ["Joaquim", "Braga"],
        ["Lívia", "Campelo"],
        ["Mateus", "Dorneles"],
        ["Olga", "Siqueira"],
      ],
      subjects: ["math"],
    },
    {
      grade: "7",
      name: "7º A",
      students: [
        ["Pedro", "Vilela"],
        ["Raíssa", "Nogueira"],
        ["Samuel", "Peixoto"],
        ["Teresa", "Amaral"],
        ["Ubiratã", "Reis"],
      ],
      subjects: ["math"],
    },
  ],
  color: "#0369a1",
  confirmed: false,
  families: [
    {
      children: [{ maySee: true, name: ["Sofia", "Alves"] }],
      email: at("marina"),
      name: ["Marina", "Alves"],
      relation: "mother",
    },
    {
      children: [{ maySee: true, name: ["Dandara", "Reis"] }],
      email: at("jussara"),
      name: ["Jussara", "Reis"],
      phone: "+5548955550143",
      relation: "mother",
    },
  ],
  key: "seed-rio-manso",
  // The first grade's is its teacher's to take, who signs in to do it.
  life: everyDay("3º A", "6º A", "7º A"),
  name: "Escola Rio Manso",
  parentKey: TOWN.key,
  place: "BR",
  staff: [
    { email: at("zilda"), name: ["Zilda", "Coutinho"], phone: "+554835550166", role: "principal" },
    { name: ["Rosana", "Lins"], role: "counselor" },
    { email: at("lara"), name: ["Lara", "Brito"], place: { inClass: "1º A" }, role: "teacher" },
    { name: ["Irene", "Fagundes"], place: { inClass: "3º A" }, role: "teacher" },
    { name: ["Saulo", "Bernardes"], place: { inClass: "6º A" }, role: "teacher" },
    { name: ["Cátia", "Vidigal"], place: { inClass: "7º A" }, role: "teacher" },
  ],
  timeZone: "America/Sao_Paulo",
  year: SPRING_YEAR,
};

/** Nobody has read these places' privacy law, so they're practice spaces: first names, and no families. */
const ACACIAS: SeededSchool = {
  classes: [
    {
      grade: "6",
      name: "6.º A",
      students: [
        ["Ximena", ""],
        ["Yael", ""],
        ["Emiliano", ""],
        ["Regina", ""],
        ["Matías", ""],
        ["Valeria", ""],
        ["Tadeo", ""],
      ],
      subjects: ["math"],
    },
    {
      grade: "1",
      name: "1.º A",
      students: [
        ["Abril", ""],
        ["Bruno", ""],
        ["Renata", ""],
      ],
      subjects: ["science"],
    },
  ],
  confirmed: true,
  contract: runningYear({
    contactName: "Lucía Ferrer",
    contactRole: "Directora",
    people: 350,
    plan: "schoolAndLessons",
    price: price(16_800_000, { currency: "MXN" }),
  }),
  key: "seed-acacias",
  life: [
    { ahead: DAYS_AHEAD, className: "6.º A", subject: "math" },
    { ahead: DAYS_AHEAD, className: "1.º A", hasMarks: false, subject: "science" },
  ],
  makeUpDays: TOWN_YEAR.makeUpDays,
  name: "Colegio Las Acacias",
  place: "MX",
  staff: [
    { email: at("lucia"), name: ["Lucía", "Ferrer"], role: "principal" },
    { name: ["Inés", "Duarte"], role: "counselor" },
    {
      email: at("ramiro"),
      name: ["Ramiro", "Solís"],
      place: { inClass: "6.º A" },
      role: "teacher",
    },
    {
      email: at("ramiro"),
      name: ["Ramiro", "Solís"],
      place: { inClass: "1.º A" },
      role: "teacher",
    },
  ],
  timeZone: "America/Mexico_City",
  year: AUTUMN_YEAR,
};

const OAKFIELD: SeededSchool = {
  classes: [
    {
      grade: "5",
      name: "5 Elm",
      students: [
        ["Imogen", ""],
        ["Rafi", ""],
        ["Wren", ""],
        ["Osian", ""],
        ["Beatrix", ""],
        ["Kwame", ""],
      ],
      subjects: ["math"],
    },
  ],
  confirmed: true,
  contract: ENDING_TRIAL,
  key: "seed-oakfield",
  life: [{ ahead: DAYS_AHEAD, className: "5 Elm", subject: "math" }],
  makeUpDays: TOWN_YEAR.makeUpDays,
  name: "Oakfield Primary",
  place: "GB-ENG",
  staff: [
    { email: at("priya"), name: ["Priya", "Nair"], role: "principal" },
    { email: at("alun"), name: ["Alun", "Rees"], place: { inClass: "5 Elm" }, role: "teacher" },
  ],
  timeZone: "Europe/London",
  year: AUTUMN_YEAR,
};

/** It pays for School alone: its days, its marks and its families, with none of our lessons. */
const QUARRY_HILL: SeededSchool = {
  classes: [
    {
      grade: "6",
      name: "6 North",
      students: [
        ["Asa", "Whitlock"],
        ["Bea", "Lindqvist"],
        ["Cal", "Okoro"],
        ["Dov", "Reyes"],
        ["Elsie", "Tran"],
        ["Finn", "Maddox"],
        ["Gia", "Romano"],
        ["Hugo", "Baptiste"],
        ["Isla", "Novak"],
        ["Jonas", "Achebe"],
        ["Kit", "Sorensen"],
        ["Lou", "Haddix"],
      ],
      subjects: ["math", "science"],
    },
  ],
  color: "#9a3412",
  confirmed: true,
  contract: runningYear({
    contactName: "Ines Calder",
    contactRole: "Principal",
    people: 12,
    plan: "school",
    price: price(28_800, { currency: "USD", payHow: "check" }),
  }),
  families: [
    {
      children: [{ maySee: true, name: ["Bea", "Lindqvist"] }],
      email: at("signe"),
      name: ["Signe", "Lindqvist"],
      relation: "mother",
    },
  ],
  key: "seed-quarry-hill",
  life: [
    {
      alert: {
        kind: "allergy",
        name: ["Finn", "Maddox"],
        words: "Bee stings. EpiPen in the school bag.",
      },
      className: "6 North",
      subject: "math",
    },
  ],
  name: "Quarry Hill School",
  place: "US-OR",
  staff: [
    { email: at("ines"), name: ["Ines", "Calder"], role: "principal" },
    { name: ["Mae", "Dunn"], role: "counselor" },
    {
      email: at("wade"),
      name: ["Wade", "Ellison"],
      place: { inClass: "6 North" },
      role: "teacher",
    },
  ],
  timeZone: "America/Los_Angeles",
  year: AUTUMN_YEAR,
};

/** A country nobody prepared, and a teacher alone in it, trying everything. */
const ORRIN: SeededSchool = {
  classes: [
    {
      grade: "4",
      name: "Fourth",
      students: [
        ["Tam", ""],
        ["Ode", ""],
        ["Bex", ""],
      ],
      subjects: ["math"],
    },
  ],
  confirmed: false,
  contract: RUNNING_TRIAL,
  key: "seed-orrin",
  kind: "solo",
  name: "Teresa's class",
  place: "ZZ",
  staff: [{ email: at("teresa"), name: ["Teresa", "Orr"], role: "teacherAlone" }],
  timeZone: "Atlantic/Azores",
  year: AUTUMN_YEAR,
};

/** A country that exists only here, with every odd rule at once: five terms, two sessions a day, 1 is best. */
const HARBOR: SeededSchool = {
  classes: [
    {
      grade: "4",
      name: "Ring 4 East",
      students: [
        ["Ode", ""],
        ["Runa", ""],
        ["Tam", ""],
        ["Ilse", ""],
        ["Joss", ""],
        ["Pell", ""],
      ],
      subjects: ["sea", "sky"],
    },
    { grade: "5", name: "Ring 5 East", students: [["Bex", ""]], subjects: ["sea"] },
  ],
  confirmed: false,
  key: "seed-harbor",
  name: "Harbor Rings School",
  place: "ZZ",
  rules: VELDORA_RULES,
  staff: [
    { email: at("mira"), name: ["Mira", "Tannen"], role: "principal" },
    { email: at("osk"), name: ["Osk", "Lund"], place: { inClass: "Ring 4 East" }, role: "teacher" },
  ],
  timeZone: "Atlantic/Azores",
  year: AUTUMN_YEAR,
};

const TEACHING: { school: SeededSchool; teaching: SeededTeaching[] }[] = [
  {
    school: RIVERBEND,
    teaching: [
      { meets: [at9(1), at9(3), at9(5)], name: "6A", subject: "math", taught: 2 },
      { meets: [at11(1), at11(3)], name: "7B", subject: "math", taught: 0 },
    ],
  },
  {
    school: QUARRY_HILL,
    teaching: [{ meets: [at9(1), at9(2), at9(4)], name: "6 North", subject: "math", taught: 2 }],
  },
  {
    school: JARDIM,
    teaching: [{ meets: MATH_AT_JARDIM, name: "6º A", subject: "math", taught: 21 }],
  },
  {
    school: RIO_MANSO,
    teaching: [{ meets: [at9(1), at9(2), at9(4)], name: "1º A", subject: "portuguese", taught: 3 }],
  },
];

/** A year that's over and not closed: every term is, some students need a second exam and one a council. */
const YEAR_AT_JARDIM = {
  className: "6º A",
  comments: {
    "Davi Esteves": {
      history: "Conta bem o que leu e liga um fato ao outro.",
      math: "Já resolve frações equivalentes. O próximo passo é problemas com frações.",
    },
  },
  marks: {
    "Davi Esteves": { math: [4.1, 5.2, 6, 6.3] },
    "Heitor Lobo": { math: [3.5, 4, 4.5, 5], portuguese: [5, 5.2, 5.5, 5.5] },
    "Tainá Moreira": { science: [5, 5.4, 5.8, 6.2] },
  },
  recovery: { "Heitor Lobo": { math: 4.8, portuguese: 5 }, "Tainá Moreira": { science: 7.1 } },
  school: JARDIM,
} satisfies SeededClassYear;

export const SCHOOLS: SeededSchool[] = [
  RIVERBEND,
  JARDIM,
  TOWN,
  IPE,
  RIO_MANSO,
  ...TOWN_SCHOOLS,
  LINHA_NOVA,
  MORRO_AZUL,
  ACACIAS,
  OAKFIELD,
  QUARRY_HILL,
  ORRIN,
  HARBOR,
  LARKFIELD,
];

const ROUNDS: readonly SeededRound[] = [
  {
    gradeKeys: ["6", "7"],
    name: "running",
    office: TOWN,
    schools: [
      { done: ["6º A"], givenBy: ["Beto", "Lacerda"], school: IPE },
      { done: ["6º A"], givenBy: ["Zilda", "Coutinho"], school: RIO_MANSO },
      // The first is done, the second never began and the third is halfway.
      ...TOWN_SCHOOLS.map((school, place) => ({
        done: [["6º A", "7º A"], [], ["7º A"]][place] ?? [],
        givenBy: school.staff[0]?.name ?? (["", ""] as const),
        school,
      })),
    ],
    title: "Avaliação do bimestre",
  },
  {
    gradeKeys: ["6", "7"],
    name: "running",
    office: RIVERBEND,
    schools: [{ done: ["6A"], givenBy: ["Grace", "Lin"], school: RIVERBEND }],
    title: "Ratios across the school",
  },
];

const AVA = ["Ava", "Moss"] as const;
const JILL = ["Jill", "Moss"] as const;

/** Somebody wrote to everyone who reads messages, and not everybody was answered. */
const TALKS: readonly { school: SeededSchool; talks: readonly SeededTalk[] }[] = [
  {
    school: RIVERBEND,
    talks: [
      {
        about: AVA,
        adult: JILL,
        answer: "Yes, both of them can come. The library is open until 5.",
        language: "en",
        staff: ["Dana", "Cole"],
        words: "Can Ava and Max wait in the library after school this week?",
      },
      {
        about: AVA,
        adult: JILL,
        answer: "It’s on the 14th, at 9. I’ll send the page home with Ava.",
        language: "en",
        staff: ["Cora", "Bell"],
        words: "When is the reading test?",
      },
      {
        about: AVA,
        adult: JILL,
        answer: "Thank you, Jill. I’ll change it today.",
        language: "en",
        staff: ["Rita", "Alvarez"],
        words: "I have a new phone number from Monday: +1 503 555 0149.",
      },
      {
        about: AVA,
        adult: JILL,
        answer: "Of course. I’ll look for Ava at lunch tomorrow.",
        language: "en",
        staff: ["Nadia", "Yoon"],
        words: "Ava is a little nervous about the science fair. Could you two talk?",
      },
      {
        about: ["Tara", "Bloom"],
        adult: ["Nell", "Bloom"],
        answer: "The even ones on page 48. Tara has until Thursday.",
        language: "en",
        staff: ["Theo", "Park"],
        words: "Which exercises did Tara miss on Monday?",
      },
      {
        about: ["Kofi", "Mensah"],
        adult: ["Abena", "Mensah"],
        answer: "Yes! Kofi counted all the way to 60.",
        language: "en",
        staff: ["June", "Abbott"],
        words: "Did Kofi show you the counting game?",
      },
      {
        about: ["Max", "Moss"],
        adult: JILL,
        answer: "Any book Max likes is fine, ten minutes a night.",
        language: "en",
        staff: ["Hope", "Adler"],
        words: "What should Max read at home?",
      },
    ],
  },
  {
    school: JARDIM,
    talks: [
      {
        about: ["Davi", "Esteves"],
        adult: ["Nilza", "Esteves"],
        answer: "Pode sim. A secretaria abre às 7h30.",
        language: "pt",
        staff: ["Sandra", "Prado"],
        words: "Posso buscar o boletim do Davi na segunda?",
      },
      {
        about: ["Lia", "Fontes"],
        adult: ["Célia", "Fontes"],
        answer: null,
        language: "pt",
        staff: ["Ivo", "Sampaio"],
        words: "A Lia anda dormindo mal. O senhor pode conversar com a gente?",
      },
      {
        about: ["Davi", "Esteves"],
        adult: ["Nilza", "Esteves"],
        answer: "Frações equivalentes. Mandei uma lista curta pela agenda.",
        language: "pt",
        staff: ["Marina", "Alves"],
        words: "O que o Davi precisa rever para a recuperação?",
      },
      {
        about: ["Clara", "Duarte"],
        adult: ["Rui", "Duarte"],
        answer: "Foi muito bem. Ajudou o grupo todo.",
        language: "pt",
        staff: ["Caetano", "Mello"],
        words: "Como a Clara foi na apresentação?",
      },
    ],
  },
  {
    school: IPE,
    talks: [
      {
        about: ["Miguel", "Arantes"],
        adult: ["Edna", "Arantes"],
        answer: "Volta na quinta, no horário de sempre.",
        language: "pt",
        staff: ["Beto", "Lacerda"],
        words: "O ônibus da linha 3 volta quando?",
      },
    ],
  },
  {
    school: RIO_MANSO,
    talks: [
      {
        about: ["Sofia", "Alves"],
        adult: ["Marina", "Alves"],
        answer: "Sim, das 8h às 11h, com lanche.",
        language: "pt",
        staff: ["Zilda", "Coutinho"],
        words: "Tem aula no sábado?",
      },
      {
        about: ["Dandara", "Reis"],
        adult: ["Jussara", "Reis"],
        answer: "Que alegria! Hoje a Dandara leu para a turma.",
        language: "pt",
        staff: ["Lara", "Brito"],
        words: "A Dandara leu o nome do mercado sozinha!",
      },
    ],
  },
  ...TOWN_SCHOOLS.map((school) => ({
    school,
    talks: (school.families ?? []).flatMap(({ children, name }) =>
      children.map(({ name: about }) => ({
        about,
        adult: name,
        answer: "Na sexta, às 19h, na quadra.",
        language: "pt",
        staff: school.staff[0]?.name ?? (["", ""] as const),
        words: "Quando é a reunião de famílias?",
      })),
    ),
  })),
];

/** The month its card paid is always the one it is now. */
async function payByCard({ classes, key }: SeededSchool): Promise<void> {
  const month = {
    periodEnd: new Date(Date.now() + 20 * MS_PER_DAY),
    periodStart: new Date(Date.now() - 10 * MS_PER_DAY),
    seats: classes.reduce((sum, one) => sum + one.students.length, 0),
    startedAt: new Date(Date.now() - 10 * MS_PER_DAY),
  };

  await db
    .insert(tables.subscriptions)
    .values({
      ...month,
      id: seededId(key, "subscription"),
      plan: "schoolAndLessons",
      provider: "stripe",
      referenceId: seededId(key, "school"),
      status: "active",
    })
    .onConflictDoUpdate({ set: month, target: tables.subscriptions.id });
}

function listAdults({ families = [], staff }: SeededSchool): (SeededAdult | SeededFamily)[] {
  return [...staff, ...families];
}

/** What its teachers and its team left for each other: Grace for whoever stands in, and Nadia's own steps. */
async function seedRiverbendTeam(): Promise<void> {
  // What Sam finds when he stands in for Grace.
  await leaveClasses({
    by: ["Grace", "Lin"],
    className: "6A",
    codes: ["6.RP.A.3.a", "6.RP.A.3.b"],
    key: RIVERBEND.key,
    note: "We stopped at the table on page 48.",
    subject: "math",
    timeZone: RIVERBEND.timeZone,
  });

  await seedSteps(RIVERBEND, [
    {
      about: AVA,
      by: ["Nadia", "Yoon"],
      daysSince: null,
      said: "Nervous about the science fair.",
      step: "Talk at lunch on Wednesday",
    },
    {
      about: ["Gus", "Nolan"],
      by: ["Nadia", "Yoon"],
      daysSince: 14,
      said: "Late four times this month.",
      step: "Meet with the family about the bus",
    },
  ]);
}

/** A text that came back to Mina, with the words of its teacher. */
const MINAS_TEXT = {
  name: ["Mina", "Cho"],
  reply:
    "The story about your bus is the part I’ll remember, because it shows why somebody needs a phone. Say what you think in your first sentence next time, so we know where you’re going.",
  text: "Some people say phones are bad at school and some people say they are good.\n\nLast week my bus broke down and I got home an hour late. I called my mom so nobody got scared. If my phone was at home I would not know what to do.\n\nPhones can also be a problem. In class people look at them and miss what the teacher says. So I think we should bring them, but keep them in our bags until the last bell.",
} as const;

/** The class that sits an official exam this year: its test, and the paths that came of it. */
async function seedExamined() {
  const examined = { className: "9º A", school: JARDIM, teacher: ["Caetano", "Mello"] } as const;
  // Its paths are to the exam's own skills, which it writes.
  await seedExam(examined);
  return seedPaths(examined);
}

/** Everybody who signs in to one of them by email. */
async function writeAccounts(): Promise<void> {
  const accounts = new Map(
    [
      ...SCHOOLS.flatMap((school) => listAdults(school)),
      ...CUSTOMERS.flatMap(({ payer }) => payer ?? []),
    ].flatMap(({ email, name }) => (email ? [[email, name.join(" ")] as const] : [])),
  );

  await Promise.all(
    [...accounts].map(([email, name]) => {
      const username = `school_${email.split("@")[0]}`;

      return db
        .insert(tables.users)
        .values({ email, emailVerified: true, name, username })
        .onConflictDoUpdate({ set: { username }, target: tables.users.email })
        .returning()
        .then(foundRow);
    }),
  );
}

/**
 * Invented schools in five countries, one of them a town with six. Marina works in two of them and has a
 * daughter in a third. The sign-ins are in the local app guide.
 */
export async function seedSchools(): Promise<void> {
  await writeAccounts();
  await seedCurricula();
  await seedWritingTasks();

  // The town comes before the schools that name it.
  await writeSchool(TOWN);

  await Promise.all(
    SCHOOLS.filter((school) => school !== TOWN).map((school) => writeSchool(school)),
  );

  await Promise.all(
    TEACHING.map(({ school: { key, timeZone }, teaching }) =>
      writeTeaching({ key, teaching, timeZone }),
    ),
  );

  const math = { className: "6A", school: RIVERBEND, teacher: ["Grace", "Lin"] } as const;

  const { courseId, lessonId, ...practice } = await seedClassLesson(math);
  await seedClassWork({ ...math, ...practice, away: ["Ben", "Ito"] });
  await seedClassWriting(math);

  await seedEarlyWriting([
    {
      className: "1B",
      school: RIVERBEND,
      shown: 2,
      subject: "english",
      teacher: ["Hope", "Adler"],
    },
    {
      className: "1º A",
      school: RIO_MANSO,
      shown: 0,
      subject: "portuguese",
      teacher: ["Lara", "Brito"],
    },
    {
      className: "1º B",
      school: IPE,
      shown: 0,
      subject: "portuguese",
      teacher: ["Beto", "Lacerda"],
    },
  ]);

  await seedGradedTexts([
    { ...math, subject: "english", typed: MINAS_TEXT },
    ...TOWN_SCHOOLS.map((school) => ({
      className: "6º A",
      school,
      subject: "portuguese",
      teacher: school.staff[0]?.name ?? ["", ""],
    })),
  ]);

  await seedClassTest({ ...math, ...practice });
  const units = await seedUnits({ courseId, lessonId });

  const heard = await seedHeardLessons([
    {
      className: "1A",
      course: "Math, grade 1",
      file: "en",
      picture: "apple",
      school: RIVERBEND,
      subject: "math",
      teacher: ["June", "Abbott"],
    },
    {
      className: "1º A",
      course: "Língua Portuguesa, 1º ano",
      curriculum: "bncc-2018",
      file: "pt",
      picture: "alphabet block",
      school: RIO_MANSO,
      subject: "portuguese",
      teacher: ["Lara", "Brito"],
      test: "O começo das palavras",
    },
    {
      className: "1.º A",
      course: "Ciencias, 1.º grado",
      file: "es",
      picture: "seedling",
      school: ACACIAS,
      subject: "science",
      teacher: ["Ramiro", "Solís"],
    },
  ]);

  await seedRiverbendTeam();
  const spoken = await seedSpanish(RIVERBEND);
  await seedUniversity();
  await seedClassYear(YEAR_AT_JARDIM);
  await seedClassYear({ className: "6.º A", school: ACACIAS });
  await seedClassYear({ className: "Ring 4 East", school: HARBOR });

  await seedPractice({
    ...practice,
    className: "5 Elm",
    daysAgo: 20,
    school: OAKFIELD,
    subject: "math",
    teacher: ["Alun", "Rees"],
  });

  const onPaths = await seedExamined();

  await seedFamilies({
    adults: [
      { reads: "en", who: ["Jill", "Moss"] },
      { reads: "ar", who: ["Tariq", "Saleh"] },
    ],
    away: ["Omar", "Saleh"],
    child: ["Ava", "Moss"],
    className: "6A",
    mother: ["Jill", "Moss"],
    school: RIVERBEND,
    teacher: ["Grace", "Lin"],
  });

  await seedTraining([
    { course: "teach-fractions:en", key: RIVERBEND.key, minutes: [11], who: ["Grace", "Lin"] },
    { course: "check-in-class:en", key: RIVERBEND.key, minutes: [9], who: ["Grace", "Lin"] },
    { course: "teach-fractions:pt", key: IPE.key, minutes: [12, 8], who: ["Marina", "Alves"] },
    { course: "check-in-class:pt", key: JARDIM.key, minutes: [7], who: ["Marina", "Alves"] },
  ]);

  await seedPictures([...units, ...heard, ...onPaths, ...spoken]);

  // One classes are taking now, a town's and a school's own.
  for (const round of ROUNDS) {
    // oxlint-disable-next-line no-await-in-loop -- Few, and each writes in many schools.
    await seedRound(round, practice);
  }

  await Promise.all(TALKS.map(({ school, talks }) => seedTalks(school, talks)));
  await Promise.all(SCHOOLS.map((school) => seedHistory(school)));
  await seedTown({ schools: [...TOWN_SCHOOLS, IPE], town: TOWN });
  await Promise.all([...TOWN_SCHOOLS, IPE, JARDIM].map((school) => seedHandIns(school)));

  await seedTownList({
    asked: MORRO_AZUL,
    schools: [...TOWN_SCHOOLS, IPE, LINHA_NOVA, RIO_MANSO],
    town: TOWN,
  });

  await payByCard(RIVERBEND);
  await seedCustomers(practice);

  // The counts Results and our team see, from the students above.
  const now = new Date();
  const counted = SCHOOLS.filter(({ kind }) => kind === undefined);
  await tallySeeded(counted);

  await countSchoolsUse({ now, schoolIds: counted.map(({ key }) => seededId(key, "school")) });
}
