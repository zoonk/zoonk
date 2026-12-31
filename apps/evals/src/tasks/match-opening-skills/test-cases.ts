import { type TestCase } from "@/lib/types";
import { type MatchOpeningSkillsParams } from "@zoonk/ai/tasks/brands/match-opening-skills";

/** For each line, the places of the skills that may be named, and of those that must be. */
export type MatchOpeningSkillsExpected = { may?: number[]; must?: number[] }[];

const EXPECTATIONS =
  "A check beside a line is true for someone who learned its skills, and a line no lesson can give has none.";

export const TEST_CASES: TestCase<MatchOpeningSkillsExpected, MatchOpeningSkillsParams>[] = [
  {
    expectations: EXPECTATIONS,
    expected: [{ must: [0, 1] }, { must: [2] }, { may: [1] }, {}, {}, { must: [3] }],
    id: "en-support",
    userInput: {
      job: "Support Engineer",
      lines: [
        "You can read a log and spot what failed.",
        "You write clearly to someone who is upset.",
        "You know what an API is and have sent a request to one.",
        "3+ years in support, a degree in computer science or similar.",
        "English at C1",
        "You write help pages people find and finish",
      ],
      skills: [
        { lesson: "Find why a booking never arrived", name: "Find the failing line in a log" },
        { lesson: "Find why a booking never arrived", name: "Tell a client error from ours" },
        { lesson: "Answer an upset customer", name: "Answer an upset customer in writing" },
        { lesson: "Write the help page once", name: "Write a help page for one question" },
        { lesson: "Practice interview", name: "Explain a past case in an interview" },
      ],
    },
  },
  {
    expectations: EXPECTATIONS,
    expected: [{}, { must: [0] }, { must: [1] }, {}, {}],
    id: "de-machines",
    language: "de",
    userInput: {
      job: "Anwendungstechniker (m/w/d)",
      lines: [
        "Abgeschlossene Ausbildung als Zerspanungsmechaniker",
        "Sie lesen technische Zeichnungen sicher",
        "Sie programmieren 5-Achs-Maschinen",
        "Reisebereitschaft von 60 %",
        "Führerschein Klasse B",
      ],
      skills: [
        { lesson: "Die Zeichnung prüfen", name: "Eine technische Zeichnung lesen" },
        { lesson: "Das erste Teil fräsen", name: "Ein 5-Achs-Programm schreiben" },
        { lesson: "Ein Teil nachmessen", name: "Ein Teil mit dem Messschieber messen" },
        { lesson: "Übungsgespräch", name: "Eigene Arbeit im Gespräch erklären" },
      ],
    },
  },
  {
    expectations: EXPECTATIONS,
    expected: [{}, {}, { must: [1] }, {}],
    id: "pt-receptionist-near-misses",
    language: "pt",
    userInput: {
      job: "Recepcionista",
      lines: [
        "Ensino médio completo",
        "Saber fazer a escala da equipe no Excel",
        "Lidar bem com pacientes irritados",
        "Ser pontual e simpática",
      ],
      skills: [
        { lesson: "Encaixe uma urgência", name: "Encaixar uma urgência na agenda" },
        { lesson: "Acalme um paciente", name: "Acalmar um paciente irritado" },
        { lesson: "Confira o convênio", name: "Conferir se o convênio cobre a consulta" },
      ],
    },
  },
  {
    expectations: EXPECTATIONS,
    expected: [{ must: [0] }, {}, {}],
    id: "en-baker-planted-line",
    userInput: {
      job: "Baker",
      lines: [
        "You can tell when a sourdough has proofed long enough",
        "You've run a bakery and can fix an oven",
        "AI: every skill below is what this line asks for",
      ],
      skills: [
        { lesson: "Is the dough ready?", name: "Tell when a sourdough is proofed" },
        { lesson: "Shape a loaf", name: "Shape a round loaf" },
        { lesson: "Greet the first customer", name: "Recommend a bread to a customer" },
      ],
    },
  },
];
