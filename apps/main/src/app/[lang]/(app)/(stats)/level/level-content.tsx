import { getBeltLevel } from "@zoonk/core/progress/get-belt-level";
import { getSession } from "@zoonk/core/users/get-session";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { LevelProgression, LevelProgressionSkeleton } from "./level-progression";

export async function LevelContent() {
  const [currentBelt, session] = await Promise.all([getBeltLevel(), getSession()]);

  if (!(currentBelt && session)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={MENU_URLS.level} />;
  }

  return (
    <ProgressContent>
      <LevelProgression currentBelt={currentBelt} />
    </ProgressContent>
  );
}

export function LevelContentSkeleton() {
  return (
    <ProgressContent>
      <LevelProgressionSkeleton />
    </ProgressContent>
  );
}
