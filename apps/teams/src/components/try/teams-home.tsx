import { ZoonkForTeams } from "@/components/steps/step-page";
import { LearnLink } from "@zoonk/learn/learn-link";

export function TeamsHome() {
  return (
    <LearnLink className="hit-area relative -mx-2 rounded-lg px-2 py-1" href="/">
      <ZoonkForTeams />
    </LearnLink>
  );
}
