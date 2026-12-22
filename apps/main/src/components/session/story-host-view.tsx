import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { MainStoryHost } from "@zoonk/learner-web/components/session/main-story-host";
import { getLearnerBuddy } from "@zoonk/learner-web/lib/learn/learner-buddy";

/** What a story on this screen marks as seen, links to and plays from, for this learner. */
export async function StoryHostView({ children }: { children: React.ReactNode }) {
  const [profile, buddy] = await Promise.all([getLearningProfile(), getLearnerBuddy()]);

  return (
    <MainStoryHost buddy={buddy} soundsEnabled={profile?.soundsEnabled ?? true}>
      {children}
    </MainStoryHost>
  );
}
