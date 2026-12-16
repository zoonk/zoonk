import "server-only";
import { isStillAsked } from "../../../library/items/item-image";
import { readWritingPrompt } from "../../essays/writing-contract";
import { getItemMarking } from "../../scoring/mock-points";
import { isMockAnswerPresent } from "../mock-answer-presence";
import { type MockView } from "../mock-contract";
import { getSectionPace } from "../mock-pace";
import { type MockQuestion } from "../mock-view-contract";
import { readMockAnswer } from "./mock-answers";
import { loadMockEssayItems } from "./mock-essays";
import { loadMockItems, toMockQuestionView } from "./mock-items";
import { getSectionPlace } from "./mock-navigation";
import { listSectionPlays } from "./mock-plays";
import { numberMockQuestions } from "./mock-sections";
import { type MockSitting, getSectionDeadline } from "./owned-mock";

export async function loadCurrentSection({
  areas,
  mock,
}: {
  areas: Map<string, string>;
  mock: MockSitting;
}): Promise<MockView["current"]> {
  const section = mock.conditions.sections[mock.sectionIndex];

  if (!section) {
    return null;
  }

  const [items, essays] = await Promise.all([
    loadMockItems(section.itemIds),
    loadMockEssayItems(section.essays),
  ]);

  const answered = new Set(
    mock.answers.flatMap((answer) =>
      isMockAnswerPresent(readMockAnswer(answer.answer)) ? [answer.itemId] : [],
    ),
  );

  const questions = section.itemIds.flatMap((itemId): Omit<MockQuestion, "number">[] => {
    const item = items.get(itemId);

    return item && isStillAsked({ answered: answered.has(itemId), item })
      ? [
          {
            ...toMockQuestionView({ item, mock }),
            area: areas.get(item.skillId) ?? null,
            ...(mock.conditions.scoring === "net" && {
              wrongPenalty: getItemMarking({ conditions: mock.conditions, itemId }).wrongPenalty,
            }),
          },
        ]
      : [];
  });

  const written = section.essays.flatMap((itemId): Omit<MockQuestion, "number">[] => {
    const essay = essays.get(itemId);
    const writing = essay ? readWritingPrompt(essay.content.writing) : null;

    return essay
      ? [
          {
            area: areas.get(essay.item.skillId) ?? null,
            context: essay.content.context,
            entry: null,
            format: "essay",
            image: null,
            itemId,
            ...(writing && { writing }),
            options: null,
            question: essay.content.question,
            select: null,
            set: null,
            skillId: essay.item.skillId,
            unit: null,
            visual: null,
          },
        ]
      : [];
  });

  const asked = new Set([...section.itemIds, ...section.essays]);

  const numbered = numberMockQuestions([...questions, ...written]).map(({ number, question }) => ({
    ...question,
    number,
  }));

  const shownIds = numbered.map((question) => question.itemId);
  const rows = mock.answers.filter((answer) => asked.has(answer.itemId));

  const drafts = rows.map((answer) => ({
    answer: readMockAnswer(answer.answer),
    durationMs: answer.durationMs,
    flagged: answer.flagged,
    itemId: answer.itemId,
    revision: answer.revision ?? answer.id,
  }));

  return {
    ...getSectionPlace({ itemIds: shownIds, navigation: section.navigation, rows }),
    deadline: getSectionDeadline(mock).toISOString(),
    drafts,
    kind: section.kind ?? null,
    pace: getSectionPace({
      essays: written.length,
      itemSeconds: section.navigation?.itemSeconds,
      kind: section.kind,
      minutes: section.minutes,
      questions: questions.length,
      startedAt: mock.sectionStartedAt,
    }),
    plays: listSectionPlays({ plays: mock.listeningPlays, questions: numbered }),
    questionTotal: questions.length > 0 ? questions.length : written.length,
    questions: numbered,
    section: mock.sectionIndex,
  };
}
