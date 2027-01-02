import { useDayWords } from "@/components/given/day";
import { DayAhead, DayCount, DayThing, DaysAhead } from "@/components/look/days-ahead";
import { toFacePerson } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { getPersonPath, getTrainingPath } from "@/lib/lead-paths";
import { getRequirementPath } from "@/lib/required-paths";
import { type seeDaysAhead } from "@zoonk/core/teams/results/see-days-ahead";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";

type Seen = z.output<typeof seeDaysAhead.output>;
type Course = Seen["now"]["courses"][number];

const FACE_SIZE = 48;

function CourseDay({ company, course }: { company: string; course: Course }) {
  const { done, id, isRequired, people, picture, title, underWay } = course;
  const href = isRequired ? getRequirementPath(company, id) : getTrainingPath(company, id);

  return (
    <DayThing open={{ href }} picture={picture} title={title}>
      <PeopleMeter done={done} total={people} underWay={underWay} />
    </DayThing>
  );
}

function More({ company, count }: { company: string; count: number }) {
  const t = useExtracted();

  return (
    count > 0 && (
      <LearnLink
        className="text-muted-foreground hover:text-foreground hit-area relative"
        href={getCompanyPath(company, "/courses")}
      >
        {t({
          description:
            "[more-things] Ends a short list of courses, tasks and questions: how many others there are, such as “2 more”.",
          id: "moreThings",
          message: "{count, number} more",
          values: { count },
        })}
      </LearnLink>
    )
  );
}

function Learned({ count, people }: NonNullable<Seen["learned"]>) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <DayCount count={format.number(count)}>
      {t({
        description:
          "Beside a large number on the first page of whoever runs a company's training: how many of its people learned something in the last seven days. The whole reads “9 of 14 learned this week”.",
        message: "of {people, number} learned this week",
        values: { people },
      })}
    </DayCount>
  );
}

const countHeld = ({ courses, starts }: Seen["now"]) => courses.length + starts.length;

/** Who starts on a day comes first, then the courses it's for. */
function Held({ company, held: { courses, starts } }: { company: string; held: Seen["now"] }) {
  const t = useExtracted();

  return (
    <>
      {starts.map((person) => (
        <DayThing
          art={<PersonFace isNamed person={toFacePerson(person)} size={FACE_SIZE} />}
          key={person.id}
          open={{ href: getPersonPath(company, person.id) }}
          title={t({
            description: "Somebody's first day at a company. {name} is their first name.",
            message: "{name} starts",
            values: { name: getFirstName(person.name) },
          })}
        />
      ))}
      {courses.map((course) => (
        <CourseDay company={company} course={course} key={course.id} />
      ))}
    </>
  );
}

/** Today, then the next days that hold something. Nothing at all where no day does. */
export function HomeDays({ company, days, learned, now, today }: Seen & { company: string }) {
  const t = useExtracted();
  const toDay = useDayWords(today);

  if (days.length === 0 && now.courses.length === 0 && now.starts.length === 0 && !learned) {
    return null;
  }

  return (
    <DaysAhead>
      <DayAhead
        day={t("Today")}
        holds={Math.max(1, countHeld(now) + (learned ? 1 : 0))}
        isToday
        more={<More company={company} count={now.more} />}
      >
        {learned && <Learned {...learned} />}
        <Held company={company} held={now} />
      </DayAhead>
      {days.map(({ day, ...held }) => (
        <DayAhead
          day={toDay(day)}
          holds={countHeld(held)}
          key={toIsoDay(day)}
          more={<More company={company} count={held.more} />}
        >
          <Held company={company} held={held} />
        </DayAhead>
      ))}
    </DaysAhead>
  );
}
