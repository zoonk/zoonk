import { ZoonkForTeams } from "@/components/steps/step-page";
import { LearnLink } from "@zoonk/learn/learn-link";

/** Our mark, leading back to the public site: somebody trying it has no other place here. */
export function TeamsHome() {
  return (
    <LearnLink className="hit-area relative -mx-2 rounded-lg px-2 py-1" href="/">
      <ZoonkForTeams />
    </LearnLink>
  );
}
