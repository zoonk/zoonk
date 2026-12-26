import { NR_17, type SubjectPhrases, says, saysBoth, saysOnly } from "./says";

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

const WORK_SAFETY = says(
  "(?:office|workplace|work) safety",
  "health and safety",
  "safety (?:basics|training|at work|on day one)",
  "seguranca (?:do|no) (?:trabalho|escritorio|primeiro dia)",
  "nr[- ]?1",
  "(?:seguridad|prevencion de riesgos) (?:en (?:el trabajo|la oficina)|laboral(?:es)?)",
  String.raw`arbeits(?:sicherheit|schutz)\w*`,
  // The word of the law itself for what everybody hears each year. Beside others it can be about one machine.
  String.raw`(?:sicherheits|jahres)unterweisung\w*`,
  String.raw`^unterweisung(?:en)?(?: 20\d\d)?$`,
  "sicherheit (?:im buro|am arbeitsplatz|bei der arbeit)",
  "securite au (?:travail|bureau)",
  "sicurezza (?:sul lavoro|in ufficio)",
  String.raw`bezpieczenstw\w+ (?:w (?:pracy|biurze)|pracy)`,
  "bhp",
  "safety in each job",
  "seguridad en cada puesto",
  "arbeitsschutz am eigenen platz",
  "securite a chaque poste",
);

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
        "(?:seguridad|higiene) (?:de los alimentos|alimentaria)",
        "manipulador(?:es|a|as)? de alimentos",
        "carne de manipulador",
        "food (?:handler|manager|worker)s?(?: cards?| permits?)?",
        String.raw`(?:lebensmittel|kuchen)hygiene\w*`,
        "haccp",
        "appcc",
        "hygiene alimentaire",
        "igiene (?:degli alimenti|alimentare)",
        String.raw`higien\w+ zywnosci`,
        "higiene alimentar",
      ),
      saysBoth(CLEAN, FOOD_PLACES),
    ],
    saysOnly("higiene", "hygiene", "boas praticas"),
  ],
  [
    "protectiveEquipment",
    [
      says(
        "ppe",
        "protective equipment",
        "epis?",
        "nr[- ]?6",
        "equipamentos? de protecao(?: individual)?",
        "equipos? de proteccion(?: individual)?",
        String.raw`schutzausrustung\w*`,
        "equipements? de protection(?: individuelle)?",
        "dispositivi di protezione(?: individuale)?",
        "dpi",
        String.raw`srodk\w+ ochrony(?: indywidualnej)?`,
      ),
    ],
  ],
  ["safetyCommittee", [says("cipa", "nr[- ]?5", String.raw`cipeir\w+`, "safety committee")]],
  [
    "machines",
    [
      says(
        "nr[- ]?12",
        "machine(?:ry|s)? safety",
        "machines,? (?:and )?tools(?: and ladders)?",
        "seguranca (?:em|com|de|das|nas) maquinas",
        "(?:operar|usar) (?:as )?maquinas(?: com seguranca)?",
        "(?:repairing machines(?: safely)?|lock-?out(?:[ /-]?tag-?out)?)",
        "machines and tools",
        "reparar maquinas(?: sin riesgo)?",
        "machines, (?:tools, forklifts and ladders|outils, chariots et echelles)",
        "maquinas, (?:herramientas, carretillas y escaleras|ferramentas, empilhadores e escadas)",
        "maschinen, werkzeuge, stapler und leitern",
        "macchine, attrezzi, muletti e scale",
        "maszyny, narzedzia, wozki widlowe i drabiny",
      ),
    ],
    saysOnly("machines", "maquinas", "maschinen", "macchine", "maszyny"),
  ],
  [
    "heights",
    [
      says(
        "nr[- ]?35",
        "work(?:ing)? (?:at heights?|up high)",
        "trabajos? en alturas?",
        "(?:fall protection|ladder safety|hohenarbeit|travail en hauteur|lavori in quota)",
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
        "carretillas? elevadoras?",
        "empilhadores?",
        String.raw`gabelstapler\w*`,
        "chariots? elevateurs?",
        "carrelli? elevator[ei]",
        "muletti?",
        String.raw`wozk\w+ widlow\w+`,
        "nr[- ]?11",
      ),
    ],
  ],
  [
    "construction",
    [
      says(
        "nr[- ]?18",
        "(?:basic )?safety (?:in|on) (?:the )?construction(?: sites?)?",
        "construction (?:site )?safety",
        "safety on a building site",
        "building sites?",
        "seguridad en (?:la obra|la construccion|obras?)",
        "seguranca (?:basica )?(?:na|em|de) (?:construcao(?: civil)?|obras?)",
      ),
    ],
  ],
  [
    "callCenter",
    [
      says(
        "telemarketing",
        "teleatendimento",
        "(?:saude|ergonomia|pausas?) n[ao]s? (?:call ?centers?|centra(?:l|is) de atendimento)",
        "(?:health|ergonomics|breaks) in (?:the |a )?call cent(?:er|re)s?",
      ),
    ],
    says(NR_17),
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
    says(NR_17),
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
  [
    "firstAid",
    [
      says(
        "first[ -]aid(?:ers?)?",
        "primeros auxilios",
        "erste hilfe",
        String.raw`ersthelf\w*`,
        "premiers secours",
        String.raw`secouris\w+`,
        "primo soccorso",
        "pierwsz(?:a|ej) pomocy?",
        "primeiros socorros",
      ),
    ],
  ],
  [
    "healthViolence",
    [
      saysBoth(
        ["violence", "violencia"],
        ["hospitals?", "hospital(?:es)?", "home care", "domicilio"],
      ),
    ],
  ],
  [
    "healthPrivacyTexas",
    [saysBoth(["texas"], ["health information", "medical privacy", "informacion de salud"])],
  ],
  [
    "committeeTimeOff",
    [
      saysBoth(
        ["safety committee", "comite de seguridad"],
        ["time", "tiempo", "training", "capacitacion"],
      ),
    ],
  ],
  [
    "noise",
    [
      says(
        String.raw`(?:loud )?noise(?: at work)?|hearing (?:conservation|protection|loss)`,
        String.raw`ruidos?(?: fuerte)?|proteccion auditiva|conservacion auditiva`,
        String.raw`ruido ocupacional|protecao auditiva`,
        "larm (?:und vibrationen|am arbeitsplatz)|gehorschutz|bruit (?:et vibrations|au travail)",
        "rumore (?:e vibrazioni|sul lavoro)|halas i drgania|ochrona sluchu",
      ),
    ],
  ],
  [
    "airborneInfections",
    [
      says(
        String.raw`airborne|aerosol transmissible|infections that travel by air|tuberculosis`,
        String.raw`infecciones que viajan por el aire|por el aire|aerosoles`,
      ),
    ],
  ],
  [
    "fire",
    [
      says(
        "fire (?:safety|drills?|evacuation|wardens?|training|extinguishers?)",
        "fire: what everybody has to know",
        "fire and emergencies",
        "extintores?",
        "incendios?",
        String.raw`brandschutz\w*`,
        "(?:securite|risque) incendie",
        "antincendio",
        String.raw`(?:ochron\w+ )?przeciwpozarow\w+`,
        "nr[- ]?23",
      ),
    ],
  ],
  [
    "deskWork",
    [
      says(
        "dse",
        "display screen equipment",
        "(?:trabajar|trabajo) (?:frente a|con) (?:una |la )?pantallas?",
        "(?:desk|home|screen) working",
        "work(?:ing)? (?:at (?:a |their )?desks?|(?:from|at) home|(?:at|on) (?:a )?screens?)(?: safely)?",
      ),
    ],
  ],
  // One is the safety every company owes in each job, and the other what a course of ours can teach of it.
  ["safetyBasics", [WORK_SAFETY]],
  ["jobSafety", [WORK_SAFETY]],
];
