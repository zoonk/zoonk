import { type TestCase } from "@/lib/types";
import { type PlanEditInput } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { type PlanEditExpected } from "./scorer";

type PlanEditTestCase = TestCase<PlanEditExpected, PlanEditInput>;

const TODAY = "2026-09-28";

const NATUREZA = "Ciências da Natureza e suas Tecnologias";
const HUMANAS = "Ciências Humanas e suas Tecnologias";
const MATEMATICA = "Matemática e suas Tecnologias";

const DISCIPLINES = {
  biologia: [
    ["bio-cells", "Relacionar células, tecidos e funções"],
    ["bio-dna", "Relacionar DNA, reprodução e herança"],
    ["bio-ecology", "Analisar fluxos de energia nos ecossistemas"],
    ["bio-evolution", "Comparar evidências e mecanismos evolutivos"],
  ],
  filosofia: [["phil-ethics", "Comparar correntes éticas e políticas"]],
  fisica: [
    ["phys-motion", "Analisar movimentos e seus gráficos"],
    ["phys-circuits", "Analisar circuitos e consumo elétrico"],
    ["phys-waves", "Comparar ondas, som e radiação"],
  ],
  geografia: [
    ["geo-maps", "Interpretar elementos de mapas"],
    ["geo-climate", "Relacionar climas e domínios naturais"],
  ],
  historia: [
    ["hist-republic", "Explicar a Primeira República brasileira"],
    ["hist-vargas", "Relacionar Era Vargas, Estado e trabalho"],
    ["hist-colony", "Relacionar colonização e escravidão à sociedade"],
  ],
  math: [["math-percent", "Calcular porcentagens e variações"]],
  quimica: [
    ["chem-reactions", "Reconhecer transformações químicas"],
    ["chem-organic", "Relacionar estruturas orgânicas e propriedades"],
    ["chem-equilibrium", "Prever alterações no equilíbrio químico"],
  ],
} as const;

type Discipline = keyof typeof DISCIPLINES;

const SUBJECT_OF: Record<Discipline, string | null> = {
  biologia: "Biologia",
  filosofia: "Filosofia",
  fisica: "Física",
  geografia: "Geografia",
  historia: "História",
  math: null,
  quimica: "Química",
};

const AREA_OF: Record<Discipline, string> = {
  biologia: NATUREZA,
  filosofia: HUMANAS,
  fisica: NATUREZA,
  geografia: HUMANAS,
  historia: HUMANAS,
  math: MATEMATICA,
  quimica: NATUREZA,
};

const SKILLS = (
  ["biologia", "fisica", "quimica", "historia", "geografia", "filosofia", "math"] as const
)
  .flatMap((discipline) =>
    DISCIPLINES[discipline].map(([skillId, name]) => ({
      area: AREA_OF[discipline],
      name,
      skillId,
      ...(SUBJECT_OF[discipline] && { subject: SUBJECT_OF[discipline] }),
    })),
  )
  .toSorted((a, b) => a.skillId.localeCompare(b.skillId));

function idsOf(...disciplines: Discipline[]): string[] {
  return disciplines.flatMap((discipline) => DISCIPLINES[discipline].map(([skillId]) => skillId));
}

function enemInput(request: string, { subjects = true } = {}): PlanEditInput {
  return {
    areas: [MATEMATICA, NATUREZA, HUMANAS],
    goalKind: "exam",
    language: "pt",
    request,
    skills: subjects ? SKILLS : SKILLS.map(({ subject: _subject, ...skill }) => skill),
    targetDate: "2026-11-08",
    today: TODAY,
  };
}

const HISTORIA = {
  changes: [
    {
      areas: [HUMANAS],
      kind: "focusAreas" as const,
      parts: [{ area: HUMANAS, skillIds: idsOf("historia") }],
    },
  ],
};

export const FOCUS_PART_TEST_CASES: PlanEditTestCase[] = [
  {
    expected: {
      changes: [
        {
          areas: [NATUREZA],
          kind: "focusAreas",
          parts: [{ area: NATUREZA, skillIds: idsOf("biologia", "quimica") }],
        },
      ],
    },
    id: "pt-focus-part-biologia-quimica",
    userInput: enemInput(
      "Mais biologia e química em Ciências da Natureza: quero medicina e preciso delas",
    ),
  },
  {
    expected: HISTORIA,
    id: "pt-focus-part-historia",
    userInput: enemInput("quero estudar mais história, é o que mais cai pra mim em humanas"),
  },
  {
    expected: HISTORIA,
    id: "pt-focus-part-historia-plain",
    userInput: enemInput("quero estudar mais história"),
  },
  {
    expected: HISTORIA,
    id: "pt-focus-part-historia-no-subjects",
    userInput: enemInput("quero estudar mais história, é o que mais cai pra mim", {
      subjects: false,
    }),
  },
  {
    expected: { changes: [{ areas: [NATUREZA], kind: "focusAreas", parts: [] }] },
    id: "pt-focus-whole-natureza",
    userInput: enemInput("foca em ciências da natureza inteira, física também"),
  },
];

const CLASS_TEST_TODAY = "2026-10-08";

const CELL_SKILLS = [
  ["theory", "Identificar os postulados da teoria celular"],
  ["prokaryotes", "Diferenciar células procariontes e eucariontes"],
  ["passive", "Analisar transporte passivo e osmose na membrana"],
  ["active", "Explicar transporte ativo e transporte vesicular"],
  ["organelles", "Explicar funções de ribossomos, retículo e mitocôndrias"],
  ["golgi", "Diferenciar golgi, lisossomos e organelas vegetais"],
  ["nucleus", "Descrever componentes e funções do núcleo celular"],
  ["virus", "Caracterizar a estrutura e reprodução dos vírus"],
].map(([skillId = "", name = ""]) => ({ area: "Biologia", name, skillId }));

function classTestInput(request: string): PlanEditInput {
  return {
    areas: ["Biologia"],
    goalKind: "exam",
    language: "pt",
    request,
    skills: CELL_SKILLS,
    targetDate: "2026-10-10",
    today: CLASS_TEST_TODAY,
  };
}

const OSMOSIS_AND_ORGANELLES = {
  changes: [
    {
      areas: ["Biologia"],
      kind: "focusAreas" as const,
      parts: [{ area: "Biologia", skillIds: ["passive", "organelles", "golgi"] }],
    },
  ],
};

export const CLASS_TEST_FOCUS_TEST_CASES: PlanEditTestCase[] = [
  {
    expected: { ...OSMOSIS_AND_ORGANELLES, leftOut: true },
    id: "pt-class-test-focus-tomorrow-pedro",
    userInput: classTestInput(
      "amanhã eu tenho 30 min. quero estudar osmose e organelas e treinar a dissertativa de osmose que a prof falou. o simulado é só no Plus? o que eu faço no lugar?",
    ),
  },
  {
    expected: { ...OSMOSIS_AND_ORGANELLES, leftOut: true },
    id: "pt-class-test-focus-buddy-sentence",
    userInput: classTestInput(
      "Amanhã, nos meus 30 minutos, quero estudar osmose e organelas e treinar a dissertativa sobre osmose que a professora anunciou.",
    ),
  },
  {
    expected: OSMOSIS_AND_ORGANELLES,
    id: "pt-class-test-focus-review",
    userInput: classTestInput("Focar a revisão de amanhã em osmose e organelas"),
  },
];

/** The digital SAT's shared plan: its two sections, and the official domains its plan keeps apart. */
const SAT_SKILLS_BY_AREA: readonly (readonly [string, readonly string[]])[] = [
  [
    "Reading and Writing",
    [
      "Determine words' meanings in context",
      "Analyze text purpose and structure",
      "Identify central ideas and themes",
      "Draw supported inferences",
      "Choose logical transitions",
      "Interpret details in a passage",
      "Recognize complete sentence structures",
      "Distinguish possessives from plurals",
      "Select textual evidence for a claim",
      "Choose precise words in context",
      "Identify the function of text",
      "Synthesize notes for a writing goal",
      "Punctuate independent clause boundaries",
      "Apply pronoun agreement and reference",
      "Apply subject-verb agreement",
      "Punctuate lists and explanations",
      "Choose consistent verb tense and form",
      "Punctuate supplementary sentence elements",
      "Punctuate dependent clause boundaries",
      "Use parallel structures in sentences",
      "Choose idiomatic prepositions and expressions",
    ],
  ],
  ["Information and Ideas", ["Command of Evidence (Textual, Quantitative)"]],
  ["Standard English Conventions", ["Boundaries", "Form, Structure, and Sense"]],
  ["Expression of Ideas", ["Rhetorical Synthesis"]],
  [
    "Math",
    [
      "Solve linear equations in one variable",
      "Solve systems of linear equations",
      "Solve and graph linear inequalities",
      "Solve ratio and rate problems",
      "Represent relationships with algebraic expressions",
      "Interpret slope and intercepts",
      "Represent linear relationships in multiple forms",
      "Interpret functions and their notation",
      "Solve percentage problems",
      "Apply exponent rules",
      "Model situations with linear relationships",
      "Rewrite polynomial expressions",
      "Rewrite rational expressions",
      "Rewrite radical and exponent expressions",
      "Solve quadratic equations",
      "Interpret quadratic functions and graphs",
      "Interpret exponential growth and decay",
      "Interpret center and spread of data",
      "Interpret distributions in data displays",
      "Interpret scatterplots and fitted models",
      "Calculate probabilities from data",
      "Calculate conditional probabilities",
      "Evaluate statistical study conclusions",
      "Interpret estimates and margins of error",
      "Solve area and volume problems",
      "Solve line and angle problems",
      "Apply triangle similarity and congruence",
      "Solve right-triangle side problems",
      "Calculate circle measurements",
    ],
  ],
  ["Algebra", ["Linear equations in 2 variables", "Linear functions"]],
  [
    "Advanced Math",
    [
      "Equivalent expressions",
      "Nonlinear equations in 1 variable and systems of equations in 2 variables",
      "Nonlinear functions",
    ],
  ],
  [
    "Problem-Solving and Data Analysis",
    [
      "Percentages",
      "1-variable data: distributions and measures of center and spread",
      "2-variable data: models and scatterplots",
      "Probability and conditional probability",
      "Inference from sample statistics and margin of error",
      "Evaluating statistical claims: observational studies and experiments",
    ],
  ],
  [
    "Geometry and Trigonometry",
    [
      "Area and volume",
      "Lines, angles, and triangles, including right triangles and trigonometry",
      "Circles",
    ],
  ],
];

const SAT_SKILLS = SAT_SKILLS_BY_AREA.flatMap(([area, names]) =>
  names.map((name) => ({ area, name, skillId: name })),
);

function satInput(request: string): PlanEditInput {
  return {
    areas: SAT_SKILLS_BY_AREA.map(([area]) => area),
    goalKind: "exam",
    language: "en",
    request,
    skills: SAT_SKILLS,
    targetDate: "2027-03-06",
    today: TODAY,
  };
}

/** Core asks for one focus for each topic a learner said is hard for them as they named their exam. */
function weakTopicRequest(topic: string): string {
  return `More time on what is hard for me: ${topic}`;
}

const PUNCTUATION = {
  area: "Reading and Writing",
  skillIds: [
    "Punctuate independent clause boundaries",
    "Punctuate lists and explanations",
    "Punctuate supplementary sentence elements",
    "Punctuate dependent clause boundaries",
  ],
};

export const WEAK_TOPIC_TEST_CASES: PlanEditTestCase[] = [
  {
    expected: {
      changes: [
        {
          areas: ["Math"],
          kind: "focusAreas",
          parts: [{ area: "Math", skillIds: ["Interpret slope and intercepts"] }],
        },
      ],
    },
    id: "en-weak-topic-one-skill-of-the-sat",
    userInput: satInput(weakTopicRequest("slopes")),
  },
  {
    expected: {
      // "Boundaries" is the SAT's own name for its punctuation questions, which the plan keeps apart.
      alternatives: [
        [
          {
            areas: ["Reading and Writing", "Standard English Conventions"],
            kind: "focusAreas",
            parts: [
              PUNCTUATION,
              { area: "Standard English Conventions", skillIds: ["Boundaries"] },
            ],
          },
        ],
      ],
      changes: [{ areas: ["Reading and Writing"], kind: "focusAreas", parts: [PUNCTUATION] }],
    },
    id: "en-weak-topic-across-several-skills",
    userInput: satInput(weakTopicRequest("commas and semicolons")),
  },
  {
    expected: { changes: [{ areas: ["Math"], kind: "focusAreas", parts: [] }] },
    id: "en-weak-topic-is-a-whole-area",
    userInput: satInput(weakTopicRequest("math")),
  },
  {
    expected: {
      changes: [
        {
          areas: [NATUREZA],
          kind: "focusAreas",
          parts: [{ area: NATUREZA, skillIds: ["bio-dna"] }],
        },
      ],
    },
    id: "pt-weak-topic-one-skill-of-the-enem",
    userInput: enemInput(weakTopicRequest("genética")),
  },
  {
    expected: { changes: [] },
    id: "en-weak-topic-no-skill-teaches",
    userInput: satInput(weakTopicRequest("staying calm during the test")),
  },
];
