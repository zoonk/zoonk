import { type SubjectPhrases, says, saysBoth, saysOnly } from "./says";

const FOOD_PLACES = [
  String.raw`aliment\w*`,
  String.raw`bak(?:er\w*|ing)`,
  "bars?",
  "cafes?",
  "cafeterias?",
  "canteens?",
  "catering",
  "comidas?",
  String.raw`confeitari\w*`,
  "cook(?:s|ing)?",
  String.raw`cozinh\w*`,
  "deli",
  "food",
  "kitchens?",
  "lanchonetes?",
  "marmitas?",
  String.raw`merend\w*`,
  String.raw`padari\w*`,
  String.raw`pada?eir\w*`,
  "pizzarias?",
  "pizzerias?",
  String.raw`refeic\w*`,
  "refeitorios?",
  "restaurantes?",
  "restaurants?",
  String.raw`salgad\w*`,
  String.raw`acougue\w*`,
];

const CLEAN = [
  "clean(?:ing|liness)?",
  String.raw`contamina\w*`,
  String.raw`higien\w*`,
  "hygiene",
  "limpeza",
];

/** What keeps people and customers from harm. The plain ones come last, so "safety at height" is about heights. */
export const SAFETY_PHRASES: SubjectPhrases = [
  [
    "food",
    [
      says(
        String.raw`food (?:safety|handl\w+|hygiene)`,
        "handl(?:e|ing) food(?: safely)?",
        String.raw`manipul\w+ (?:de |os |com )*(?:aliment\w*|comida)`,
        "seguranca (?:alimentar|d[oe]s? alimentos)",
        "boas praticas (?:na|de|da|em|para) (?:cozinhas?|manipulacao|fabricacao|alimentos|alimentacao|padarias?|restaurantes?)",
        "vigilancia sanitaria",
        "(?:rdc|resolucao) ?(?:n.? ?)?216",
        "intoxicacao alimentar",
        "food poisoning",
      ),
      saysBoth(CLEAN, FOOD_PLACES),
      saysOnly("higiene", "hygiene", "boas praticas"),
    ],
  ],
  [
    "protectiveEquipment",
    [
      says(
        "ppe",
        "protective equipment",
        "epis?",
        "nr-?6",
        "equipamentos? de protecao(?: individual)?",
      ),
    ],
  ],
  ["safetyCommittee", [says("cipa", String.raw`cipeir\w+`, "safety committee")]],
  [
    "machines",
    [
      says(
        "nr-?12",
        "machine(?:ry|s)? safety",
        "seguranca (?:em|com|de|das|nas) maquinas",
        "(?:operar|usar) (?:as )?maquinas(?: com seguranca)?",
      ),
      saysOnly("machines", "maquinas"),
    ],
  ],
  [
    "heights",
    [
      says(
        "nr-?35",
        "work(?:ing)? at heights?",
        String.raw`trabalh\w+ (?:em|na|nas) alturas?`,
        "(?:seguranca|treinamento) (?:em|de|para) altura",
      ),
    ],
  ],
  [
    "forklifts",
    [
      says(
        "forklifts?",
        "fork-?lift trucks?",
        "lift trucks?",
        String.raw`empilhadeir\w+`,
        "montacargas",
        "nr-?11",
      ),
    ],
  ],
  [
    "construction",
    [
      says(
        "nr-?18",
        "(?:basic )?safety (?:in|on) (?:the )?construction(?: sites?)?",
        "construction (?:site )?safety",
        "seguranca (?:basica )?(?:na|em|de) (?:construcao(?: civil)?|obras?)",
      ),
    ],
  ],
  [
    "callCenter",
    [
      says(
        "nr-?17",
        "telemarketing",
        "teleatendimento",
        "(?:saude|ergonomia|pausas?) n[ao]s? (?:call ?centers?|centra(?:l|is) de atendimento)",
        "(?:health|ergonomics|breaks) in (?:the |a )?call cent(?:er|re)s?",
      ),
    ],
  ],
  [
    "checkout",
    [
      says(
        "(?:saude|ergonomia) n[ao]s? (?:caixas?|checkouts?)(?: do supermercado| de supermercado)?",
        String.raw`operador\w* de (?:caixa|checkout)`,
        "health at the (?:checkout|till)",
      ),
    ],
  ],
  [
    "preventiveHealth",
    [
      says(
        "hpv",
        "(?:prevencao|prevenir) (?:d[eoa]s? |o )?cancer",
        "outubro rosa",
        "novembro azul",
        String.raw`campanhas? de vacina\w*`,
      ),
    ],
  ],
  ["firstAid", [says("first[ -]aid(?:ers?)?")]],
  ["fire", [says("fire (?:safety|drills?|evacuation|wardens?|training)")]],
  [
    "deskWork",
    [
      says(
        "dse",
        "display screen equipment",
        "(?:desk|home|screen) working",
        "work(?:ing)? (?:at (?:a |their )?desks?|(?:from|at) home|at (?:a )?screens?)(?: safely)?",
      ),
    ],
  ],
  [
    "safetyBasics",
    [
      says(
        "(?:office|workplace|work) safety",
        "health and safety",
        "safety (?:basics|training|at work|on day one)",
        "seguranca (?:do|no) (?:trabalho|escritorio|primeiro dia)",
        "nr-?1",
        "(?:seguridad|prevencion de riesgos) (?:en (?:el trabajo|la oficina)|laboral(?:es)?)",
        String.raw`arbeits(?:sicherheit|schutz)\w*`,
        "sicherheit (?:im buro|am arbeitsplatz|bei der arbeit)",
        "securite au (?:travail|bureau)",
        "sicurezza (?:sul lavoro|in ufficio)",
        String.raw`bezpieczenstw\w+ (?:w (?:pracy|biurze)|pracy)`,
        "bhp",
      ),
    ],
  ],
];
