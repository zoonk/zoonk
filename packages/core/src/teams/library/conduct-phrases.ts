import { type SubjectPhrases, says, saysBoth } from "./says";

const HARASSMENT = [
  String.raw`harass\w*`,
  String.raw`assedi\w*`,
  String.raw`acos[oa]\w*`,
  "bullying",
  "mobbing",
];

/** How people treat each other, and what a company knows and owes. A patient's data comes before anybody's. */
export const CONDUCT_PHRASES: SubjectPhrases = [
  ["harassment", [says(...HARASSMENT)]],
  [
    "sexualViolence",
    [says("(?:sexual violence|violencia sexual|acoso sexual|agresion(?:es)? sexual(?:es)?)")],
  ],
  [
    "shopViolence",
    [
      saysBoth(
        [String.raw`violen\w+`, String.raw`robber\w*`, "robos?", "atracos?"],
        ["shops?", "stores?", "retail", "tiendas?"],
      ),
    ],
  ],
  [
    "workViolence",
    [says("(?:workplace violence|violence at work|violencia (?:en el trabajo|laboral))")],
  ],
  ["lgbtiEquality", [says(String.raw`lgbti?q?\+?`, String.raw`lgtbi?q?\+?`)]],
  ["equalPay", [says("equal pay", "igualdade salarial", "(?:equiparacao|desigualdade) salarial")]],
  [
    "equalTreatment",
    [
      says(
        "agg",
        String.raw`(?:equality|diversity|inclusion) (?:and|&|at) \w+`,
        "equal treatment",
        "(?:anti-?)?discrimination",
        String.raw`gleichbehandlung\w*`,
        String.raw`(?:anti)?diskriminierung\w*`,
      ),
    ],
  ],
  [
    "phishing",
    [
      says(
        String.raw`phish\w*`,
        "(?:strong |safe )?passwords?",
        "scam (?:emails?|messages?|calls?)",
        "senhas?",
        "palavras?-passe",
        "golpes?",
        "contrasenas?",
        "correos? fraudulentos?",
        String.raw`passwort\w*`,
        String.raw`passworter\w*`,
        "hameconnage",
        "mots? de passe",
        String.raw`password\w*`,
        "(?:email|e-mail) (?:truffa|fraudolent[ei])",
        "hasl(?:a|o|ami|em)",
        String.raw`wyludz\w+`,
      ),
    ],
  ],
  [
    "healthPrivacy",
    [
      says(
        "hipaa",
        "patients?'?s? (?:privacy|data|records?|information)",
        "health (?:information|privacy|records?)",
        "informacion de salud",
        "(?:datos|privacidad) (?:medic[oa]s|de salud|de (?:los )?pacientes)",
      ),
    ],
  ],
  [
    "customerData",
    [
      says(
        "gdpr",
        "lgpd",
        "rgpd",
        "ccpa",
        "dsgvo",
        "rodo",
        "(?:personal|private|customers?'?s?|clients?'?s?|patients?'?s?) data",
        "data (?:protection|privacy)",
        "privacy",
        "dados (?:pessoais|(?:d[eoa]s? )?(?:clientes?|pacientes?)|de quem e paciente)",
        "protecao de dados",
        "privacidade",
        "datos (?:personales|de (?:los )?(?:clientes|pacientes))",
        "proteccion de datos",
        "privacidad",
        String.raw`datenschutz\w*`,
        String.raw`(?:personenbezogene\w*|persoenliche|kunden)[ -]?daten`,
        "donnees (?:personnelles|(?:des )?clients?)",
        "protection des donnees",
        "confidentialite",
        "dati (?:personali|(?:dei )?clienti)",
        "protezione dei dati",
        String.raw`dan\w+ (?:osobow\w+|klientow)`,
        String.raw`ochron\w+ danych`,
      ),
    ],
  ],
  [
    "cyberDirectors",
    [
      says("nis-?2"),
      saysBoth(
        [String.raw`cyber\w*`, String.raw`ciber\w*`],
        [
          "directors?",
          "board",
          "management",
          "direcao",
          String.raw`diretor\w*`,
          "gestores",
          "direccion",
          String.raw`directiv\w*`,
          "geschaftsleitung",
          String.raw`geschaftsfuhr\w*`,
          String.raw`vorstand\w*`,
          "dirigeants?",
          "direction",
          "direzione",
          "dirigenti",
          String.raw`zarzad\w*`,
        ],
      ),
    ],
  ],
  [
    "aiOversight",
    [
      saysBoth(
        [
          "ai",
          "ia",
          "ki",
          "artificial intelligence",
          "inteligencia artificial",
          String.raw`sztuczn\w+`,
        ],
        [
          "hiring",
          String.raw`recruit\w*`,
          String.raw`recrut\w*`,
          "contratacao",
          "contratar",
          "seleccion de personal",
          "contratacion",
          "personalauswahl",
          String.raw`einstellung\w*`,
          String.raw`bewerb\w*`,
          "recrutement",
          String.raw`embauch\w*`,
          String.raw`assunzion\w*`,
          "selezione del personale",
          String.raw`rekrutacj\w*`,
        ],
      ),
    ],
  ],
  [
    "aiAtWork",
    [
      says(
        "(?:ai|artificial intelligence|chatgpt)(?: tools)? (?:at work|safely|responsibly|literacy|act)",
        "(?:ia|inteligencia artificial|chatgpt) (?:no trabalho|en el trabajo|com seguranca|con seguridad)",
        "(?:ki|kunstliche intelligenz|kuenstliche intelligenz) (?:bei der arbeit|am arbeitsplatz|im betrieb|sicher nutzen)",
        "ki-(?:kompetenz|verordnung|schulung)",
        "(?:ia|intelligence artificielle) au (?:travail|bureau)",
        "(?:ia|intelligenza artificiale) (?:al|sul) lavoro",
        String.raw`(?:ai|sztuczn\w+ inteligencj\w+) w (?:pracy|firmie)`,
      ),
    ],
  ],
  [
    "corruption",
    [
      says(
        String.raw`brib\w+`,
        String.raw`(?:anti-?)?corru[pz]\w+`,
        "(?:anti-?)?subornos?",
        "(?:anti-?)?sobornos?",
        "propinas?",
        String.raw`(?:anti-?)?korruption\w*`,
        String.raw`bestech\w+`,
        "pots?-de-vin",
        "tangent[ei]",
        String.raw`lapow\w+`,
        String.raw`korupcj\w+`,
      ),
    ],
  ],
  ["fraud", [says("(?:prevent(?:ing)?|spot(?:ting)?) fraud", "fraud (?:prevention|awareness)")]],
];
