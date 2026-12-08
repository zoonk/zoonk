import { type BlueprintContent } from "./blueprint-contract";

export const EMPTY_BLUEPRINT_CONTENT: BlueprintContent = {
  edition: {
    check: null,
    citations: [],
    dates: [],
    noticeUrl: null,
    questionCount: null,
    sourceHash: null,
    timeZone: null,
    year: null,
  },
  structure: { formats: [], mock: null, rules: [], subjects: [] },
  topicFrequency: [],
};
