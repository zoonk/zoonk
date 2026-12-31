import { useExtracted } from "next-intl";
import { KindPicture } from "./kind-picture";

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
