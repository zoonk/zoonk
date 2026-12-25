import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";

export const OFFERED_CALL: Extract<TutorToolOffer, { kind: "conversationCall" }> = {
  call: {
    character: { name: "Ana", role: "recruiter" },
    defaultMinutes: 2,
    limit: null,
    // oxlint-disable-next-line no-magic-numbers -- The lengths a call can take, in minutes.
    minutes: [1, 2, 3, 5],
    paused: false,
    plusMinutes: [],
  },
  chapterId: "01a11014-0000-7000-8000-000000000002",
  goalId: "01a11014-0000-7000-8000-00000000000a",
  kind: "conversationCall",
  unitTitle: "Talking about your projects",
};
