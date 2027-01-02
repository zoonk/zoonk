import { NR_17, type SubjectPhrases, says, saysBoth } from "./says";

const HARASSMENT = [String.raw`harass\w*`, String.raw`acos[oa]\w*`];

/** Trainings only some trades need. A narrower one comes before what it's part of, such as first aid in a school. */
export const TRADE_PHRASES: SubjectPhrases = [
  [
    "loneWorkers",
    [
      saysBoth(HARASSMENT, ["alone", "a solas", String.raw`isolat\w+`]),
      says("panic buttons?", "boton(?:es)? de panico"),
    ],
  ],
  [
    "cleanersHarassment",
    [saysBoth(HARASSMENT, [String.raw`clean(?:ing|ers?)`, String.raw`janitor\w*`, "limpieza"])],
  ],
  ["tippedStaff", [saysBoth(HARASSMENT, ["tips?", "tipped", "propinas"])]],
  [
    "womenAtRisk",
    [
      says("nao e nao", "no is no"),
      saysBoth(
        ["women", "woman", String.raw`mulher\w*`],
        [
          "bars?",
          "bares",
          String.raw`nightclubs?`,
          "casas? noturnas?",
          "baladas?",
          "restaurantes?",
          "risk",
          "risco",
        ],
      ),
    ],
  ],
  [
    "childcare",
    [
      says(
        "paediatric first aid",
        "child ?care",
        "early years",
        "nursery (?:nurses?|staff|workers?)",
      ),
      saysBoth(["looking after", "safeguarding"], [String.raw`(?:young )?child(?:ren)?`]),
    ],
  ],
  [
    "childrensFirstAid",
    [
      says("lei lucas"),
      saysBoth(
        ["first[ -]aid", "primeiros socorros"],
        ["schools?", "children", String.raw`escolas?`, "criancas?", "creches?"],
      ),
    ],
  ],
  [
    "childProtection",
    [
      says(
        "protecting children",
        "child (?:abuse|protection)",
        "conselho tutelar",
        "(?:protecao|abuso|violencia|maus-tratos) (?:de|contra|a|as|em) (?:criancas?|menores)",
      ),
    ],
  ],
  ["confinedSpaces", [says("nr[- ]?33", "confined spaces?", "espacos? confinados?")]],
  [
    "motorcycleCouriers",
    [says("motofretistas?", "motoboys?", "moto-?frete", "motorcycle couriers?")],
  ],
  [
    "alcohol",
    [
      says(
        "(?:serv|sell)ing alcohol",
        String.raw`(?:alcohol|liquor|bartend\w*) (?:server|service|training|permit|licen[cs]e|certification)s?`,
        "permit to serve alcohol",
        "servir (?:alcohol|bebidas alcoholicas)",
        "(?:basset|tips certification|rbs)",
        "permis d'exploitation",
        "(?:servir|vendre) de l'alcool",
      ),
    ],
  ],
  [
    "hotelTrafficking",
    [
      says(
        String.raw`(?:human|sex) trafficking`,
        "trata de personas",
        "trafico (?:de personas|humano)",
      ),
    ],
  ],
  [
    "moneyLaundering",
    [
      says(
        String.raw`(?:anti-?)?money[ -]launder\w*`,
        "aml",
        "blanqueo(?: de (?:dinero|capitales))?",
        "lavado de dinero",
        "blanchiment(?: d'argent| de capitaux)?",
        String.raw`geldwasch\w*`,
        String.raw`(?:anti)?riciclaggio(?: di denaro)?`,
        String.raw`prani\w+ pieniedzy`,
        "branqueamento(?: de capitais)?",
        "lavagem de dinheiro",
      ),
    ],
  ],
  [
    "disabilityAwareness",
    [says("learning disabilit(?:y|ies)", "autis(?:m|tic)", "oliver mcgowan")],
  ],
  [
    "careWork",
    [
      says(
        "care (?:staff|workers?|homes?|certificate)",
        "home care",
        "domiciliary care",
        "safeguarding(?: (?:adults|vulnerable adults))?",
      ),
    ],
  ],
  ["guarding", [says("sia licen[cs]e", "door (?:staff|supervisors?)", "security guards?")]],
  ["vibration", [says("(?:hand[ -]arm )?vibration", "(?:tools|machines) that shake")]],
  ["asbestos", [says("asbestos")]],
  [
    "bloodAndNeedles",
    [
      says(
        "blood(?:borne pathogens?| and needles?)",
        "needle ?sticks?",
        "infections? (?:control|and needles?|in health services|prevention)",
        "sangre y agujas",
        "(?:infecciones|control de infecciones)",
        String.raw`infektion\w*`,
        String.raw`nadelstich\w*`,
        "infections? et aiguilles",
        "infezioni",
        String.raw`zakazen\w*`,
        "infecc?(?:oes|ao)",
        "biosseguranca",
        "nr[- ]?32",
      ),
    ],
  ],
  [
    "chemicals",
    [
      says(
        "(?:hazardous |dangerous )?chemicals?(?: safety| at work)?",
        "haz(?:ardous )?com(?:munication)?",
        "coshh",
        "nr[- ]?26",
        "(?:produtos? |productos? )?quimicos?",
        String.raw`gefahrstoff\w*`,
        "produits? chimiques?",
        "prodotti chimici",
        String.raw`(?:substancj\w+ )?chemiczn\w+`,
      ),
    ],
  ],
  [
    "dangerousGoods",
    [
      says(
        "(?:shipping )?(?:dangerous goods|hazardous materials|hazmat)",
        "materiales peligrosos",
        "mercancias peligrosas",
        "mopp",
        "(?:produtos|cargas) perigos[oa]s",
      ),
    ],
  ],
  [
    "electricity",
    [
      says(
        "nr[- ]?10",
        "(?:electricity|electrical (?:safety|work))",
        "(?:eletricidade|seguranca eletrica)",
      ),
    ],
  ],
  [
    "fuel",
    [
      says(
        "nr[- ]?20",
        "fuel(?: and gas)?",
        "(?:petrol|gas) stations?",
        "combustive(?:l|is)(?: e gas)?",
        "inflamave(?:l|is)",
        "postos? de (?:gasolina|combustivel)",
      ),
    ],
  ],
  [
    "heat",
    [
      says(
        "work(?:ing)? in the heat",
        "heat (?:illness|stress|safety|stroke)",
        "trabajar con calor",
        "golpes? de calor",
        String.raw`trabalh\w+ (?:no|com|sob) (?:o )?(?:calor|sol)`,
      ),
    ],
    // NR-9 is about vibration and other dangers too.
    says("^heat$", "^calor$", "nr[- ]?9"),
  ],
  [
    "lifting",
    [
      says(
        "(?:manual|patient) handling",
        "moving (?:and handling|(?:heavy things and )?people)",
        "heavy lifting",
        "lifting (?:and carrying|in a warehouse|safely)",
        "levantar (?:y cargar |e carregar )?(?:cargas|pesos?)",
        "(?:manejo|manipulacion) (?:manual )?de cargas",
        "(?:schwer )?heben und tragen",
        "porter et soulever",
        "gestes et postures",
        "sollevare (?:e trasportare )?carichi",
        "movimentazione (?:manuale )?dei carichi",
        String.raw`podnoszeni\w+ (?:i przenoszenie )?ciezarow`,
      ),
    ],
    says("^lifting$", "^ergonomics$", "^ergonomia$", NR_17),
  ],
  [
    "fairHiring",
    [
      says("recruter sans discriminer", "non-?discrimination a l'embauche"),
      saysBoth(["discrimination"], ["hiring", "recruit(?:ing|ment)"]),
    ],
  ],
  ["staffRepresentatives", [says("cse", "elus? du cse")]],
  [
    "switchingOff",
    [
      says(
        "switching off after work",
        "right to disconnect",
        "desconexion(?: digital)?",
        "desconectar del trabajo",
      ),
    ],
  ],
  [
    "yearlyTraining",
    [says("40 hours of training(?: a year)?", "40 horas(?: de formacao)?(?: por ano)?")],
  ],
];
