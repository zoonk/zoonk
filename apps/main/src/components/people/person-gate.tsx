import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { AuthGatePage } from "@zoonk/learner-web/components/auth-gate";
import { getExtracted } from "next-intl/server";

/** A guest has no page until there's an account to keep it. */
export async function PersonGate() {
  const t = await getExtracted();

  return (
    <>
      <LearnPageBar back={{ href: "/today" }} />
      <AuthGatePage
        description={t({
          description: "Under “Your page”, to somebody who has no account to keep one yet.",
          message: "Your work, your skills and what you like, to show whoever you choose.",
        })}
        next="/page"
        title={t({ description: "Somebody's own page about themselves.", message: "Your page" })}
      />
    </>
  );
}
