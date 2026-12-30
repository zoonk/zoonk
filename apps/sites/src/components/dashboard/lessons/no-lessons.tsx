import { useExtracted } from "next-intl";
import { KindPicture } from "./kind-picture";

/** Before the first lesson: what one looks like, over the button that starts it. */
export function NoLessons() {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-4">
      <KindPicture kind="howTo" />
      <p className="text-base text-pretty">
        {t("Show your product doing something. Five screenshots make a lesson.")}
      </p>
    </div>
  );
}
