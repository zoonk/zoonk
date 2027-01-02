import { NotFoundScreen } from "@/components/not-found-screen";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";

export { getNotFoundMetadata as generateMetadata } from "@zoonk/learner-web/components/errors/not-found-page";

export const ensureStatic = "navigation";

/** What `next.config.ts` serves, with a 404, at an address in this language that no page answers. */
export default function MissingPage() {
  return (
    <NotFoundPage>
      <NotFoundScreen />
    </NotFoundPage>
  );
}
