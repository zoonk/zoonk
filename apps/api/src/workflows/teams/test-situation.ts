import { playPractice } from "@zoonk/core/practice/play-practice";
import { type PracticeTestChat, isTooClose, judgeSelfTest } from "@zoonk/core/practice/self-test";
import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { underHold } from "../brands/under-hold";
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

/** Everybody in these chats is made up, so their words may be in the run's record. */
export function testSituation(job: SituationTest): Promise<void> {
  const { holdId } = job;

  return underHold(holdId, async (onMade) => {
    const plan = await planSituationTestStep(job);

    if (!plan) {
      return;
    }

    const { first, language, more } = plan;

    const play = (chats: readonly PracticeTestChat[]) =>
      Promise.all(chats.map((chat) => playChat({ chat, holdId, language })));

    const played = await play(first);
    const rest = isTooClose(played) ? await play(more) : [];
    const result = judgeSelfTest([...played, ...rest]);

    if (await saveSituationTestStep({ ...job, result })) {
      onMade();
    }
  });
}
