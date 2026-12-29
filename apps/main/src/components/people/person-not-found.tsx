import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";
import { LearnNotFound } from "@zoonk/learner-web/frame/learn-not-found";

/** Private, taken down, blocked or never there: nobody can tell which. */
export function PersonMissing() {
  return <LearnNotFound bar={<LearnPageBar back={{ href: "/", label: "Zoonk" }} />} />;
}

/** The same with a 404, which only a static page can still answer. */
export function PersonNotFound() {
  return (
    <NotFoundPage>
      <PersonMissing />
    </NotFoundPage>
  );
}
