import { TaskClose } from "../_components/task-close";
import { TaskHeader, TaskHeaderBar, TaskHeaderSide } from "../_components/task-header";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics, useLearnRoutes } from "../learn-context";
import { Story } from "../session/story/story";
import { type StoryBeat } from "../session/story/story-beats";

export function MissionDoneScreen({
  beats,
  buddy,
  end,
  soundsEnabled,
}: {
  beats: StoryBeat[];
  buddy: LearnBuddy | null;
  end: () => void;
  soundsEnabled: boolean;
}) {
  const { track } = useLearnAnalytics();
  const { today } = useLearnRoutes();

  return (
    <>
      <TaskHeader>
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose onPress={end} />
          </TaskHeaderSide>
        </TaskHeaderBar>
      </TaskHeader>

      <Story
        beats={beats}
        exitHref={today}
        facts={{ buddy, testedOut: false }}
        headless
        key={beats[0]?.id}
        live
        onDone={() => {
          end();
          return Promise.resolve(true);
        }}
        soundsEnabled={soundsEnabled}
        track={track}
      />
    </>
  );
}
