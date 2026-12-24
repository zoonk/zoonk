import { playPractice } from "@zoonk/core/practice/play-practice";
import { type PracticeTestChat, isTooClose, judgeSelfTest } from "@zoonk/core/practice/self-test";
import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { settleHoldStep } from "../brands/steps/hold-steps";
import {
  answerTraineeStep,
  markTraineeLineStep,
  planSituationTestStep,
  saveSituationTestStep,
  speakAsTraineeStep,
} from "./steps/practice-test-steps";

type SituationTest = Extract<TeamsJob, { job: "testSituation" }>;

async function playChat({
  chat: { scene, trainee },
  holdId,
  language,
}: {
  chat: PracticeTestChat;
  holdId: string;
  language: string;
}) {
  const { hides, person, story, wants } = scene;

  const played = await playPractice({
    isHard: false,
    parts: {
      answer: ({ said, turn }) =>
        answerTraineeStep({
          holdId,
          language,
          said,
          speaker: { hides, person, story, wants },
          turn,
        }),
      mark: ({ before, line }) => markTraineeLineStep({ before, holdId, line, scene }),
      speak: ({ said }) => speakAsTraineeStep({ holdId, language, said, scene, trainee }),
    },
    scene,
  });

  return { ...played, scene, trainee };
}

/** A few chats at once, and more when they're close. Everybody in them is made up, so their words may be here. */
export async function testSituation(job: SituationTest): Promise<void> {
  const { holdId } = job;

  try {
    const plan = await planSituationTestStep(job);

    if (plan) {
      const { first, language, more } = plan;

      const play = (chats: readonly PracticeTestChat[]) =>
        Promise.all(chats.map((chat) => playChat({ chat, holdId, language })));

      const played = await play(first);
      const rest = isTooClose(played) ? await play(more) : [];
      await saveSituationTestStep({ ...job, result: judgeSelfTest([...played, ...rest]) });
    }
  } finally {
    await settleHoldStep(holdId);
  }
}
