import { says } from "./says";

/** Of an office, or of the first day anywhere. */
export const OFFICE_SAFETY = says(
  "office safety",
  "safety (?:basics|on day one)",
  "seguranca (?:d[oe]|no) (?:escritorio|primeiro dia)",
  "nr[- ]?1",
  "(?:seguridad|prevencion de riesgos) en la oficina",
  "sicherheit im buro",
  "securite au bureau",
  "sicurezza in ufficio",
  String.raw`bezpieczenstw\w+ w biurze`,
);

/** What a law asks an employer to tell everybody about the dangers of their own work, by the names people give it. */
export const JOB_SAFETY = says(
  "(?:workplace|work) safety",
  "health and safety",
  "safety (?:training|at work|in each job|talks?|briefings?|inductions?|instructions?)",
  "toolbox talks?",
  "seguranca (?:do|no) trabalho",
  "(?:treinamento|integracao|palestra|dialogo diario) de seguranca(?! d[aeo])",
  "(?:seguridad|prevencion de riesgos) (?:en el trabajo|laboral(?:es)?|en cada puesto)",
  "prl",
  "charlas? de seguridad",
  String.raw`arbeits(?:sicherheit|schutz)\w*`,
  String.raw`(?:sicherheits|jahres|erst|arbeitsschutz)unterweisung\w*`,
  // The law's own word. Beside another one it can be about a single machine.
  String.raw`^(?:jahrliche |allgemeine |regelmassige )?unterweisung(?:en)?(?: 20\d\d)?$`,
  "sicherheit (?:am arbeitsplatz|bei der arbeit)",
  "securite (?:au travail|a chaque poste)",
  "(?:formation|accueil|causerie) (?:a la )?securite(?! (?:informatique|incendie|des))",
  "sicurezza sul lavoro",
  "formazione (?:sulla )?sicurezza(?! informatica)",
  "formazione (?:generale|specifica)(?: (?:dei )?lavoratori)?",
  String.raw`bezpieczenstw\w+ (?:w pracy|pracy)`,
  "bhp",
  String.raw`instruktaz\w* (?:ogoln|stanowiskow)\w+`,
);
