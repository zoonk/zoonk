import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getLearnerBuddy } from "../../lib/learn/learner-buddy";
import { LearnerStoryHost } from "./learner-story-host";

/** What a story on this screen marks as seen, links to and plays from, for this learner. */
export async function StoryHostView({ children }: { children: React.ReactNode }) {
  const [profile, buddy] = await Promise.all([getLearningProfile(), getLearnerBuddy()]);

  return (
    <LearnerStoryHost buddy={buddy} soundsEnabled={profile?.soundsEnabled ?? true}>
      {children}
    </LearnerStoryHost>
  );
}
