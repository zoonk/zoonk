import { type PublicPerson, type Skill } from "@/lib/person";
import { PlaceMark } from "@zoonk/ui/patterns/person-page/timeline";
import { getIsoDateOptions, isoDateToUtc } from "@zoonk/utils/date-format";
import { CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Picture } from "./picture";
import { Row, RowWords, Rows } from "./rows";

function useSkillDetail() {
  const t = useExtracted();
  const format = useFormatter();

  return ({ completedOn, lessons, level, testedOn }: Skill): string => {
    const day = testedOn ?? completedOn;

    return [
      level,
      testedOn &&
        t({
          description: "On somebody's skill: they passed its test on Zoonk.",
          message: "Tested",
        }),
      !testedOn &&
        lessons !== null &&
        t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons }),
      day &&
        format.dateTime(
          isoDateToUtc(day),
          getIsoDateOptions({ isoDate: day, role: "rowMonth", today: day, year: "always" }),
        ),
    ]
      .filter(Boolean)
      .join(" · ");
  };
}

/** The work a skill shows in: their projects' pictures and the companies' logos. */
function SkillWork({ person, skill }: { person: PublicPerson; skill: Skill }) {
  const places = new Map(
    person.roles
      .filter(({ id, place }) => place.logo && skill.roleIds.includes(id))
      .map(({ place }) => [place.name, place]),
  );

  return (
    <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5">
      {person.projects
        .filter(({ id, imageUrl }) => imageUrl && skill.projectIds.includes(id))
        .map((project) => (
          <Picture
            className="h-8 w-12 rounded-md"
            key={project.id}
            project={project}
            sizes="3rem"
          />
        ))}
      {[...places.values()].map(({ logo, name }) => (
        <PlaceMark className="size-8 sm:size-8" key={name} logo={logo} name={name} />
      ))}
    </span>
  );
}

/** What someone can do. A check is a test they passed here, alone. */
export function Skills({ person }: { person: PublicPerson }) {
  const getDetail = useSkillDetail();

  return (
    <Rows className="max-w-form">
      {person.skills.map((skill) => (
        <Row key={skill.id}>
          <span className="flex w-5 shrink-0 justify-center">
            {skill.testedOn && (
              <CheckIcon aria-hidden="true" className="text-success size-4 translate-y-[2.0833%]" />
            )}
          </span>
          <RowWords detail={getDetail(skill)} title={skill.name} />
          <SkillWork person={person} skill={skill} />
        </Row>
      ))}
    </Rows>
  );
}
