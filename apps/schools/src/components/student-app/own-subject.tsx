import { getCurrentSchool } from "@/lib/current-school";
import { getOwnDonePath } from "@/lib/own-subject-paths";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { type MySubjectPage } from "@zoonk/core/schools/student/get-my-subjects";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { LanguageStudent } from "../language/language-student";
import { Door, Doors } from "../look/doors";
import { FirstCards } from "../look/first-ones";
import { DayNow } from "./day-now";
import { isTeen } from "./student-ages";
import { TopicDoor } from "./topic-doors";

/** A language's page opens on its practice, which is nowhere else, and what's due is the first card after it. */
function putPracticeFirst(day: MySubjectPage["day"]): MySubjectPage["day"] {
  const { due, tests, top } = day;

  if (!top) {
    return day;
  }

  return top.kind === "test"
    ? { ...day, tests: [top, ...tests], top: null }
    : { ...day, due: [top, ...due], top: null };
}

/** One subject of a student: what's now, where they are in its course, and what they already had. */
export async function OwnSubject({
  day,
  languages,
  subject,
  today,
  topics,
  work,
}: Omit<MySubjectPage, "finishedCourseId">) {
  const [t, me, current] = await Promise.all([getExtracted(), getMyName(), getCurrentSchool()]);

  const [speaking] = day.speaking;
  const earlier = topics.filter(({ place }) => place === "earlier");
  const near = topics.filter(({ place }) => place !== "earlier");

  return (
    <>
      <DayNow
        after={
          <>
            {near.map((topic) => (
              <TopicDoor key={topic.id} languages={languages} subject={subject} topic={topic} />
            ))}
            {work.length > 0 && (
              <Door
                kind="theirWork"
                open={{ href: getOwnDonePath(subject.id) }}
                title={t({
                  description: "What a student handed in, in one subject.",
                  message: "Your work",
                })}
              />
            )}
          </>
        }
        day={speaking ? putPracticeFirst(day) : day}
        hasBegun={work.length > 0 || topics.some(({ place }) => place !== "ahead")}
        hasLessons={Boolean(current?.school.hasLessons)}
        isOlder={isTeen(me?.isStudent ? me.age : null)}
        isSubject
        language={
          speaking && <LanguageStudent classSubjectId={subject.id} courseId={speaking.courseId} />
        }
        languages={languages}
        today={today}
      />
      {earlier.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Above the topics a student already had in a subject.",
              message: "Earlier",
            })}
          </PageSectionTitle>
          <Doors>
            <FirstCards
              cards={earlier.map((topic) => (
                <TopicDoor key={topic.id} languages={languages} subject={subject} topic={topic} />
              ))}
            />
          </Doors>
        </PageSection>
      )}
    </>
  );
}
