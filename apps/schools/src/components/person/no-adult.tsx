import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** A student the school knows no adult of. */
export function NoAdult({
  action,
}: {
  /** Left out for whoever can't add one, who asks the office. */ action?: React.ReactNode;
}) {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        actions={action}
        ground="needed"
        line={
          !action &&
          t({
            description: "To a teacher, when nobody in a student's family gets messages.",
            message: "Ask the office to add an adult",
          })
        }
        picture={getKindPicture("home")}
        title={t({
          description: "Students the school has no parent or other adult for.",
          message: "No adult yet",
        })}
      />
    </CoverShelf>
  );
}
