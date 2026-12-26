import {
  type SpeakingFormat,
  type SpeakingScoreRow,
  evenPoints,
  speakingCriteria,
} from "../speaking-format";
import { DELE_TASKS } from "./dele-tasks";

const MAX_BAND = 3;
const LEVEL_BAND = 2;
const RATER_SHARE = 0.6;
const INTERVIEWER_SHARE = 0.4;
const PAPER_POINTS = 25;
const C2_PAPER_POINTS = 33.34;

const GROUP_PASS = { kind: "group", min: 30, of: 50 } as const;

const criterion = speakingCriteria({
  display: "band",
  halfBands: false,
  levelBand: LEVEL_BAND,
  maxBand: MAX_BAND,
  scope: "task",
});

function deleRows({
  criteria,
  holistic,
  tasks,
  total,
}: {
  criteria: Readonly<Record<string, number>>;
  holistic: string;
  tasks: Readonly<Record<string, number>>;
  total: number;
}): SpeakingScoreRow[] {
  const taskRows = Object.entries(tasks).flatMap(([task, taskShare]) =>
    Object.entries(criteria).map(([key, criterionShare]) => ({
      criterion: key,
      points: evenPoints({
        max: total * RATER_SHARE * taskShare * criterionShare,
        maxBand: MAX_BAND,
      }),
      task,
    })),
  );

  return [
    ...taskRows,
    {
      criterion: holistic,
      points: evenPoints({ max: total * INTERVIEWER_SHARE, maxBand: MAX_BAND }),
      task: null,
    },
  ];
}

const BASIC_CRITERIA = [
  criterion({ key: "languageUse", name: "Uso de la lengua", sound: true, voiceOnly: false }),
  criterion({ key: "taskCompletion", name: "Cumplimiento de la tarea" }),
  criterion({ key: "interviewer", name: "Escala del entrevistador", scope: "test" }),
];

/** Inside every A1 and A2 band, language use weighs 66% and doing the task 34%. */
const BASIC_SHARES = { languageUse: 0.66, taskCompletion: 0.34 };

/** The B1 and B2 guides give no weights for their four criteria, so they count the same. */
const INTERMEDIATE_CRITERIA = [
  criterion({ key: "coherence", name: "Coherencia" }),
  criterion({ key: "fluency", name: "Fluidez", sound: true }),
  criterion({ key: "accuracy", name: "Corrección" }),
  criterion({ key: "range", name: "Alcance" }),
  criterion({ key: "holistic", name: "Escala holística", scope: "test" }),
];

const INTERMEDIATE_SHARES = { accuracy: 0.25, coherence: 0.25, fluency: 0.25, range: 0.25 };

const ADVANCED_CRITERIA = [
  criterion({ key: "fluency", name: "Fluidez", sound: true }),
  criterion({ key: "accuracy", name: "Corrección" }),
  criterion({ key: "range", name: "Alcance" }),
  criterion({ key: "taskCompletion", name: "Cumplimiento de la tarea" }),
  criterion({ key: "holistic", name: "Escala holística", scope: "test" }),
];

const ADVANCED_SHARES = { accuracy: 0.22, fluency: 0.22, range: 0.22, taskCompletion: 0.34 };

const THIRD = 1 / 3;

const PAPER = "Prueba 4: Expresión e interacción orales";
const MEDIATION_PAPER = "Expresión, mediación e interacción orales";

function deleFormat({
  level,
  total = PAPER_POINTS,
  ...format
}: Omit<SpeakingFormat, "exam" | "source" | "tasks" | "title" | "total"> & {
  total?: number;
}): SpeakingFormat {
  return {
    ...format,
    exam: "dele",
    level,
    source: `https://examenes.cervantes.es/es/dele/examenes/${level.toLowerCase()}`,
    tasks: DELE_TASKS[level],
    title: `DELE ${level}`,
    total,
  };
}

export const DELE_FORMATS: readonly SpeakingFormat[] = [
  deleFormat({
    criteria: BASIC_CRITERIA,
    level: "A1",
    minutes: { max: 10, min: 10 },
    paper: PAPER,
    pass: GROUP_PASS,
    prepMinutes: 10,
    prepTasks: ["t1", "t2"],
    rows: deleRows({
      criteria: BASIC_SHARES,
      holistic: "interviewer",
      tasks: { t1: 0.2, t2: 0.35, t3: 0.45 },
      total: PAPER_POINTS,
    }),
  }),
  deleFormat({
    criteria: BASIC_CRITERIA,
    level: "A2",
    minutes: { max: 12, min: 12 },
    paper: PAPER,
    pass: GROUP_PASS,
    prepMinutes: 12,
    prepTasks: ["t1", "t2", "t3"],
    rows: deleRows({
      criteria: BASIC_SHARES,
      holistic: "interviewer",
      tasks: { t1: 0.25, t2: 0.25, t3: 0.5 },
      total: PAPER_POINTS,
    }),
  }),
  deleFormat({
    criteria: INTERMEDIATE_CRITERIA,
    level: "B1",
    minutes: { max: 15, min: 15 },
    paper: PAPER,
    pass: GROUP_PASS,
    prepMinutes: 15,
    prepTasks: ["t1", "t2"],
    rows: deleRows({
      criteria: INTERMEDIATE_SHARES,
      holistic: "holistic",
      tasks: { t1: 0.25, t2: 0.25, t3: 0.25, t4: 0.25 },
      total: PAPER_POINTS,
    }),
  }),
  deleFormat({
    criteria: INTERMEDIATE_CRITERIA,
    level: "B2",
    minutes: { max: 20, min: 20 },
    paper: PAPER,
    pass: GROUP_PASS,
    prepMinutes: 20,
    prepTasks: ["t1", "t2"],
    rows: deleRows({
      criteria: INTERMEDIATE_SHARES,
      holistic: "holistic",
      tasks: { t1: 0.35, t2: 0.35, t3: 0.3 },
      total: PAPER_POINTS,
    }),
  }),
  deleFormat({
    criteria: ADVANCED_CRITERIA,
    level: "C1",
    minutes: { max: 20, min: 20 },
    paper: `Prueba 4: ${MEDIATION_PAPER}`,
    pass: GROUP_PASS,
    prepMinutes: 20,
    prepTasks: ["t1", "t2"],
    rows: deleRows({
      criteria: ADVANCED_SHARES,
      holistic: "holistic",
      tasks: { t1: THIRD, t2: THIRD, t3: THIRD },
      total: PAPER_POINTS,
    }),
  }),
  deleFormat({
    criteria: ADVANCED_CRITERIA,
    level: "C2",
    minutes: { max: 20, min: 20 },
    paper: `Prueba 3: ${MEDIATION_PAPER}`,
    pass: { kind: "paper", min: 20 },
    prepMinutes: 30,
    prepTasks: ["t1"],
    rows: deleRows({
      criteria: ADVANCED_SHARES,
      holistic: "holistic",
      tasks: { t1: THIRD, t2: THIRD, t3: THIRD },
      total: C2_PAPER_POINTS,
    }),
    total: C2_PAPER_POINTS,
  }),
];
