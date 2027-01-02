import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getExtracted } from "next-intl/server";
import { readAskCount } from "../safety/read-talk";
import { StopAnswering } from "./stop-answering";

/** All there is here for the adult a teacher named beside them: a student who asked, or nobody. */
export async function ColleagueToday({
  answers,
  schoolId,
}: {
  /** False while our team is still checking, when no student of that teacher is in. */
  answers: boolean;
  schoolId: string;
}) {
  const [t, waiting] = await Promise.all([getExtracted(), answers ? readAskCount(schoolId) : 0]);

  if (!answers) {
    return (
      <CoverShelf>
        <SchoolCover
          line={t("We’re checking the teacher who named you.")}
          picture={getKindPicture("helpers")}
          title={t("Thanks for saying yes")}
        />
      </CoverShelf>
    );
  }

  return (
    <div className="flex flex-col items-start gap-6">
      <CoverShelf className="w-full">
        {waiting > 0 ? (
          <SchoolCover
            actions={
              <EnterLink href={`/asks?school=${schoolId}`} size="lg">
                {t({
                  description: "[button] Opens who asked for this person.",
                  message: "See who",
                })}
              </EnterLink>
            }
            ground="needed"
            picture={getKindPicture("askAdult")}
            title={t(
              "{count, plural, one {A student asked for you} other {# students asked for you}}",
              { count: waiting },
            )}
          />
        ) : (
          <SchoolCover
            line={t("We email you when a student asks for you.")}
            picture={getKindPicture("nothing")}
            title={t("Nobody is waiting")}
          />
        )}
      </CoverShelf>
      <StopAnswering schoolId={schoolId} />
    </div>
  );
}
