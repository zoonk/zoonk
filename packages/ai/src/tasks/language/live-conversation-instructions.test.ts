import { describe, expect, it } from "vitest";
import {
  type LiveConversationInstructionsParams,
  buildLiveConversationInstructions,
} from "./live-conversation-instructions";

const apartmentCall: LiveConversationInstructionsParams = {
  continuesCall: false,
  kind: "unit",
  learnerLanguage: "pt",
  level: "A2",
  scenario: {
    character: { name: "Sarah", place: "Queen Street", role: "proprietária" },
    characterBrief: "Friendly landlord. Rent is $1,200 a month. Viewings on Saturday at 10am.",
    hints: ["Is the apartment still available?", "Can I see it on Saturday?"],
    objectives: [
      { description: "Pergunte quanto custa o aluguel.", label: "Ask about the rent" },
      { description: "Marque uma visita.", label: "Book a viewing" },
    ],
    openingLine: "Hi, this is Sarah from Queen Street. How can I help?",
    situation: "Você viu um anúncio de apartamento. Ligue para a proprietária, Sarah.",
    title: "Ligar para marcar uma visita",
  },
  targetLanguage: "en",
};

describe(buildLiveConversationInstructions, () => {
  it("gives Latin-script readers Latin captions and everyone else the stored-script rule", () => {
    const serbian = { ...apartmentCall, targetLanguage: "sr" };
    const latin = buildLiveConversationInstructions({ ...serbian, readingScript: "Latn" });
    const cyrillic = buildLiveConversationInstructions(serbian);

    expect(latin).not.toContain("in Cyrillic");
    expect(cyrillic).toContain("in Cyrillic");
  });

  it.each<Partial<LiveConversationInstructionsParams>>([
    { kind: "unit" },
    { exam: "ielts", kind: "speakingMock" },
    { exam: "toefl", kind: "speakingMock" },
    {
      examTask: {
        card: { instructions: ["Hable."], prompts: [] },
        exam: "dele",
        task: { brief: "A talk.", name: "Tarea 1", role: "examiner" },
        title: "DELE B2",
      },
      kind: "examTask",
    },
    {
      examTask: {
        card: { instructions: ["Talk together."], prompts: [] },
        exam: "cambridge",
        task: { brief: "A discussion.", name: "Part 3", role: "partner" },
        title: "B2 First",
      },
      kind: "examTask",
    },
  ])("carries a dropped $kind call on from the call so far instead of starting it", (role) => {
    const params = { ...apartmentCall, ...role } as LiveConversationInstructionsParams;
    const starting = buildLiveConversationInstructions(params);
    const continuing = buildLiveConversationInstructions({ ...params, continuesCall: true });

    expect(starting).not.toContain("{{");
    expect(continuing).not.toContain("{{");
    expect(starting).toContain(params.scenario.openingLine);
    expect(continuing).not.toContain(params.scenario.openingLine);
  });

  it("gives a role-play character the learner's note only when there is one", () => {
    const learnerNote = "Vai se mudar para Toronto em março com o cachorro.";
    const withNote = buildLiveConversationInstructions({ ...apartmentCall, learnerNote });

    const withoutNote = buildLiveConversationInstructions(apartmentCall);

    expect(withNote).not.toContain("{{");
    expect(withNote).toContain(JSON.stringify(learnerNote));
    expect(withoutNote).not.toContain(learnerNote);
  });

  it("leaves the learner's note out of an exam's examiner", () => {
    const instructions = buildLiveConversationInstructions({
      ...apartmentCall,
      exam: "ielts",
      kind: "speakingMock",
      learnerNote: "Vai se mudar para Toronto em março com o cachorro.",
    });

    expect(instructions).not.toContain("Toronto");
  });

  it("keeps dollar signs in scenario text as written", () => {
    const characterBrief = "Rent is $& and $1 a month.";

    const instructions = buildLiveConversationInstructions({
      ...apartmentCall,
      scenario: { ...apartmentCall.scenario, characterBrief },
    });

    expect(instructions).toContain(characterBrief);
  });

  it("speaks the learner's country's variety and may say the opening line in it", () => {
    const call = { ...apartmentCall, targetLanguage: "es", targetRegion: "AR" };
    const starting = buildLiveConversationInstructions(call);
    const continuing = buildLiveConversationInstructions({ ...call, continuesCall: true });

    const variety = "Español (Argentina)";

    expect(starting).not.toContain("{{");
    expect(starting).toContain(variety);
    expect(continuing).toContain(variety);
  });

  it.each([null, "MX"])("keeps the call as it was with a country of %s", (targetRegion) => {
    const call = { ...apartmentCall, targetLanguage: "es" };

    expect(buildLiveConversationInstructions({ ...call, targetRegion })).toBe(
      buildLiveConversationInstructions(call),
    );
  });

  it("keeps an exam's own variety whatever the learner's country", () => {
    const examTask = {
      card: { instructions: ["Hable."], prompts: [] },
      exam: "dele",
      task: { brief: "A talk.", name: "Tarea 1", role: "examiner" },
      title: "DELE B2",
    } as const;

    const call = { ...apartmentCall, examTask, kind: "examTask", targetLanguage: "es" } as const;

    expect(buildLiveConversationInstructions({ ...call, targetRegion: "AR" })).toBe(
      buildLiveConversationInstructions(call),
    );
  });
});
