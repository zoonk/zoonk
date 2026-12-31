import { getTeachers } from "@zoonk/core/schools/families/get-family";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { getTalks } from "@zoonk/core/schools/messages/get-messages";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { WhoToWrite } from "./who-to-write";

/** Everyone at this child's school the family already talks with, then the teachers it could write to. */
export async function Conversations({ child, timeZone }: { child: FamilyChild; timeZone: string }) {
  const [locale, talks, teachers] = await Promise.all([
    getAppLocale(),
    getTalks(),
    getTeachers({ personId: child.id }),
  ]);

  const about =
    talks.status === "ready"
      ? talks.data.flatMap((talk) =>
          talk.childIds.includes(child.id) && talk.withId !== null
            ? [{ ...talk, withId: talk.withId }]
            : [],
        )
      : [];

  return (
    <WhoToWrite
      personId={child.id}
      timeZone={timeZone}
      teachers={
        teachers.status === "ready"
          ? teachers.data.map(({ subject, ...teacher }) => ({
              ...teacher,
              subject:
                subject &&
                readName({ language: locale, languages: child.languages, name: subject }),
            }))
          : []
      }
      written={[...Map.groupBy(about, ({ withId }) => withId)].flatMap(([id, [last]]) =>
        last
          ? [
              {
                at: last.at,
                id,
                initials: last.initials ?? "",
                isMine: last.isMine,
                isNew: last.isNew,
                language: last.language,
                name: last.name ?? "",
                talkId: last.id,
                words: last.words,
              },
            ]
          : [],
      )}
    />
  );
}
