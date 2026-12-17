import { type TestCase } from "@/lib/types";
import { sumLanguageModelUsage } from "@zoonk/ai/provenance/combine-task-provenance";
import { toSectionCalls } from "@zoonk/ai/tasks/curriculum/_utils/skill-graph-sections";
import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import {
  type SkillGraphParams,
  generateSkillGraphFrame,
  generateSkillGraphSection,
} from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import {
  addNoticeSections,
  buildNoticeFramePrompt,
  extendNoticeFrame,
  listMissingNoticeSubjects,
} from "@zoonk/core/library/curriculum/notice-graph-sections";
import { type SkillGraphCase, type SkillGraphExpected } from "./library-cases";

const survey = {
  group: null,
  name: "Sampling",
  questions: 6,
  topics: ["Random samples", "Selection bias"],
  weight: null,
};

const report = {
  group: null,
  name: "Survey audit",
  questions: 4,
  topics: ["Audit a poll for selection bias and correct its conclusion"],
  weight: null,
};

const goal = "Prepare for the field survey certificate";

export const NOTICE_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  {
    expectations:
      "Teach every listed topic in its own subject. Sampling and reading tables come first. Survey audit belongs entirely in a later round and builds on selection bias. Do not restart numbering for a subject written separately.",
    expected: { laterSubject: report.name },
    id: "en-split-survey-exam",
    userInput: {
      examBlueprint: {
        name: "Field survey certificate",
        notes: [
          "The final audit applies sampling and table reading to a complete survey report. It is assessed only after all foundations.",
        ],
        subjects: [
          survey,
          { ...survey, name: "Reading tables", topics: ["Frequencies", "Percentages"] },
          {
            ...survey,
            name: "Data collection",
            topics: ["Neutral questions", "Recording missing replies"],
          },
          report,
        ],
        topicFrequency: [],
      },
      goal,
      goalKind: "exam",
      language: "en",
    },
  },
  {
    expectations:
      "A revised notice adds Survey audit. Keep the two existing Sampling skills in rounds 1 and 2. Teach the audit in round 2 after selection bias and use the existing skill as its prerequisite. Cover every listed topic.",
    expected: { laterSubject: report.name },
    id: "en-repaired-survey-notice",
    userInput: {
      examBlueprint: {
        name: "Field survey certificate",
        notes: ["The final audit builds on selection bias and concludes the second of two rounds."],
        subjects: [survey, report],
        topicFrequency: [],
      },
      goal,
      goalKind: "exam",
      language: "en",
      repairSurvey: true,
    },
  },
];

export async function repairSurveyNotice({
  params,
  outline,
}: {
  params: SkillGraphParams;
  outline: ExamOutline;
}) {
  const graph = {
    courses: [
      { countrySpecific: false, key: "stats", levels: ["beginner" as const], title: "Statistics" },
    ],
    estimatedHours: 0.8,
    phases: [
      { estimatedHours: 0.4, milestone: "Draw a sample", title: "Sampling" },
      { estimatedHours: 0.4, milestone: "Spot bias", title: "Checking a survey" },
    ],
    skills: survey.topics.map((topic, index) => ({
      area: survey.name,
      course: "stats",
      description: index ? "Spot who a poll leaves out." : "Choose a random sample.",
      estimatedLessons: 4,
      examWeight: 3,
      key: index ? "bias" : "sample",
      level: "beginner" as const,
      name: index ? "Detect selection bias" : "Draw random samples",
      phase: index + 1,
      prerequisites: index ? ["sample"] : [],
      topics: [topic],
    })),
  };

  const draft = await generateSkillGraphFrame(buildNoticeFramePrompt({ graph, outline, params }));

  const frame = extendNoticeFrame({
    draft: draft.output,
    graph,
    subjects: listMissingNoticeSubjects({ graph, outline }),
  });

  const written = await Promise.all(
    toSectionCalls(frame.sections).map((sections) =>
      generateSkillGraphSection({ params, part: { frame, library: null, sections } }),
    ),
  );

  const { graph: data } = addNoticeSections({
    frame,
    graph,
    needsCoverage: false,
    outline,
    written,
  });

  const { systemPrompt, userPrompt } = draft;

  return {
    data,
    systemPrompt,
    usage: sumLanguageModelUsage([draft.usage, ...written.map((part) => part.usage)]),
    userPrompt,
  };
}
