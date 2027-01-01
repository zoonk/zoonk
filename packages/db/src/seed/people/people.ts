type SeedRole = {
  /** At the seeded company, whose team confirmed it. */
  atCompany?: boolean;
  ended?: number;
  key: string;
  kind: "school" | "work";
  line?: string;
  placeName: string;
  started: number;
  title: string;
};

type SeedProject = {
  about?: string;
  imageUrl?: string;
  key: string;
  line: string;
  role?: string;
  title: string;
  url?: string;
};

type SeedSkill = {
  /** Learned here, and passed its test when `testedOn` says so. */
  certificate?: {
    completedOn: string;
    lessons: number;
    level?: string;
    targetLanguage?: string;
    testedOn?: string;
  };
  key: string;
  name: string;
  projects?: readonly string[];
  roles?: readonly string[];
};

export type SeedPerson = {
  contact?: string;
  email: string;
  interests?: readonly {
    line?: string;
    title: string;
    verb: "do" | "listen" | "play" | "read" | "use" | "watch";
  }[];
  isPublished?: boolean;
  isRemoved?: boolean;
  isSearchable?: boolean;
  language: string;
  line?: string;
  links?: readonly string[];
  name: string;
  /** What they went by before. */
  pastUsername?: string;
  place?: string;
  plus?: boolean;
  projects?: readonly SeedProject[];
  roles?: readonly SeedRole[];
  skills?: readonly SeedSkill[];
  username: string;
};

/** Invented people, one for each state a page can be in. The first has everything a page shows. */
export const SEED_PEOPLE: readonly SeedPerson[] = [
  {
    contact: "nora@havnboats.example",
    email: "nora@zoonk.test",
    interests: [
      { line: "Mira Holt", title: "The Salt Orchard", verb: "read" },
      { title: "Boat restoration videos", verb: "watch" },
      { title: "Harbor field recordings", verb: "listen" },
      { title: "Nyckelharpa", verb: "play" },
      { title: "Winter swimming", verb: "do" },
      { line: "Halden Tools", title: "Low-angle jack plane", verb: "use" },
    ],
    isPublished: true,
    language: "en",
    line: "I build wooden boats that fit in a family garage.",
    links: [
      "https://havnboats.example/",
      "https://www.instagram.com/havnboats",
      "https://www.youtube.com/@havnboats",
    ],
    name: "Nora Lindqvist",
    pastUsername: "nora_boats",
    place: "Bergen, Norway",
    plus: true,
    projects: [
      {
        about:
          "A family of four wanted to row and sail, and had a garage with 4.2 meters to spare. I drew a boat that comes apart in two, so it hangs on one wall all winter.\n\nIt took eleven weeks and forty square meters of larch.",
        imageUrl: "/catalog/chapters/engineering.webp",
        key: "halves",
        line: "4.2 meters long, and it hangs on a wall all winter.",
        role: "boatyard",
        title: "A boat in two halves",
        url: "https://havnboats.example/two-halves",
      },
      {
        imageUrl: "/catalog/chapters/arts.webp",
        key: "oars",
        line: "Spruce, 900 grams each, for a rower with a bad shoulder.",
        role: "boatyard",
        title: "Oars you can lift with one hand",
      },
      {
        imageUrl: "/catalog/chapters/science.webp",
        key: "bender",
        line: "A box, a kettle and twenty minutes.",
        role: "boatyard",
        title: "A steam bender from a wallpaper stripper",
      },
      {
        imageUrl: "/catalog/chapters/culture.webp",
        key: "sail",
        line: "Eight teenagers, one weekend, a sail each.",
        title: "Sewing a first sail",
      },
    ],
    roles: [
      {
        key: "boatyard",
        kind: "work",
        line: "Draws and builds small boats with the people who will row them.",
        placeName: "Havn Boatyard",
        started: 2021,
        title: "Boatbuilder",
      },
      {
        atCompany: true,
        ended: 2021,
        key: "support",
        kind: "work",
        line: "Answered people who work for themselves and wait to be paid.",
        placeName: "Marlowick",
        started: 2018,
        title: "Customer support specialist",
      },
      {
        ended: 2018,
        key: "school",
        kind: "school",
        placeName: "Bergen School of Wooden Boats",
        started: 2016,
        title: "Boatbuilding",
      },
    ],
    skills: [
      {
        certificate: { completedOn: "2026-02-20", lessons: 32, testedOn: "2026-03-12" },
        key: "joinery",
        name: "Wood joinery",
        projects: ["halves", "oars"],
      },
      {
        certificate: {
          completedOn: "2026-09-18",
          lessons: 60,
          level: "B2",
          targetLanguage: "en",
          testedOn: "2026-10-03",
        },
        key: "english",
        name: "English",
        roles: ["support"],
      },
      {
        certificate: { completedOn: "2026-06-30", lessons: 24 },
        key: "bookkeeping",
        name: "Bookkeeping for one-person businesses",
      },
      { key: "bending", name: "Steam bending", projects: ["bender"] },
    ],
    username: "nora_lindqvist",
  },
  {
    email: "iris@zoonk.test",
    interests: [
      { title: "Tile restoration", verb: "do" },
      { line: "Mira Holt", title: "The Salt Orchard", verb: "read" },
    ],
    isPublished: true,
    language: "en",
    line: "I draw the screens people use to get paid.",
    links: ["https://github.com/iris-falkland-example"],
    name: "Iris Falkland",
    place: "Porto, Portugal",
    plus: true,
    // A long career: two jobs in a row at one company, and most of the others at places with no page.
    roles: [
      {
        atCompany: true,
        key: "lead",
        kind: "work",
        placeName: "Marlowick",
        started: 2023,
        title: "Lead product designer",
      },
      {
        atCompany: true,
        ended: 2023,
        key: "designer",
        kind: "work",
        placeName: "Marlowick",
        started: 2021,
        title: "Product designer",
      },
      {
        ended: 2021,
        key: "tram",
        kind: "work",
        placeName: "Norte Tram Company",
        started: 2018,
        title: "Timetable and signage designer",
      },
      {
        ended: 2018,
        key: "studio",
        kind: "work",
        placeName: "Studio Quatro Cantos",
        started: 2017,
        title: "Designer",
      },
      {
        ended: 2017,
        key: "junior",
        kind: "work",
        placeName: "Studio Quatro Cantos",
        started: 2016,
        title: "Junior designer",
      },
      {
        ended: 2016,
        key: "museum",
        kind: "work",
        placeName: "Museum of River Tiles",
        started: 2016,
        title: "Gallery guide",
      },
      {
        ended: 2016,
        key: "degree",
        kind: "school",
        placeName: "Ribeira School of Design",
        started: 2012,
        title: "Bachelor’s degree, Graphic design",
      },
    ],
    username: "iris_falkland",
  },
  {
    contact: "https://www.linkedin.com/in/jonas-weber-example",
    email: "jonas@zoonk.test",
    interests: [{ title: "Schach", verb: "play" }],
    isPublished: true,
    isSearchable: false,
    language: "de",
    line: "Ich bringe Menschen nach einem Schlaganfall wieder zum Sprechen.",
    links: ["https://www.linkedin.com/in/jonas-weber-example"],
    name: "Jonas Weber",
    place: "Leipzig, Deutschland",
    plus: true,
    roles: [
      {
        key: "clinic",
        kind: "work",
        line: "Arbeitet mit Patientinnen und Patienten der Frührehabilitation.",
        placeName: "Rehaklinik am Auwald",
        started: 2019,
        title: "Leitender Sprachtherapeut für neurologische Frührehabilitation",
      },
    ],
    skills: [{ key: "first-aid", name: "Erste Hilfe" }],
    username: "jonas_weber",
  },
  {
    email: "rui@zoonk.test",
    isPublished: true,
    language: "pt",
    name: "Rui Tavares",
    plus: true,
    projects: [
      {
        key: "stall",
        line: "Pão, queijo e um caderno de contas.",
        title: "A barraca da feira de sábado",
      },
    ],
    username: "rui_tavares",
  },
  {
    email: "mina@zoonk.test",
    isPublished: true,
    language: "en",
    line: "I fix old radios.",
    name: "Mina Okafor",
    skills: [{ key: "soldering", name: "Soldering" }],
    username: "mina_okafor",
  },
  {
    email: "leo@zoonk.test",
    language: "en",
    line: "Not ready to show this yet.",
    name: "Leo Marsh",
    plus: true,
    username: "leo_marsh",
  },
  {
    email: "vera@zoonk.test",
    isPublished: true,
    isRemoved: true,
    language: "en",
    line: "Staff took this one down.",
    name: "Vera Stone",
    plus: true,
    username: "vera_stone",
  },
];
