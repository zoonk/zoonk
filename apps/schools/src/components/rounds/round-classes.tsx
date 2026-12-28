"use client";

import { getClassWorkPath, getTestPath } from "@/lib/school-paths";
import { getTownSchoolPath } from "@/lib/town-paths";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useRoundNames } from "./use-round-names";

type Progress = NonNullable<RoundPage["progress"]>;
type ClassLeft = Progress["left"][number];
type Props = { page: RoundPage & { progress: Progress } };

/** Where whoever leads a school reads what a class did. A town's office never opens one. */
function getHref({ assignmentIds, id }: Pick<ClassLeft, "assignmentIds" | "id">) {
  const [only, ...more] = assignmentIds;
  return only && (more.length > 0 ? getClassWorkPath(id) : getTestPath(only));
}

/** Who gives the test in a class that still owes it, and in which subjects. */
function useAboutClass({ round }: Pick<RoundPage, "round">) {
  const locale = useAppLocale();
  const { saySubject } = useRoundNames(round);
  const list = new Intl.ListFormat(locale, { type: "unit" });

  return ({ subjectKeys, teachers }: ClassLeft): string[] =>
    [list.format(teachers), list.format(subjectKeys.map((key) => saySubject(key)))].filter(Boolean);
}

/** One class of a school that made the test, which opens what the class did. */
function ClassRow({ left, page }: { left: ClassLeft; page: RoundPage }) {
  const about = useAboutClass(page)(left).join(" · ");
  const href = getHref(left);

  const body = (
    <ListRowContent className={about ? "py-2.5" : undefined}>
      <ListRowTitle>{left.name}</ListRowTitle>
      {about && <ListRowDescription>{about}</ListRowDescription>}
    </ListRowContent>
  );

  return href ? <ListRowLink href={href}>{body}</ListRowLink> : <ListRow>{body}</ListRow>;
}

/** One school of a town with its classes that still owe the test. It opens how to reach the school. */
function SchoolRow({
  left,
  page,
  school: { id, name },
}: {
  left: readonly ClassLeft[];
  page: RoundPage;
  school: { id: string; name: string };
}) {
  const sayAbout = useAboutClass(page);

  return (
    <ListRowLink href={getTownSchoolPath(id)}>
      <ListRowContent className="py-2.5">
        <ListRowTitle>{name}</ListRowTitle>
        {left.map((one) => (
          <ListRowDescription key={one.id}>
            {[one.name, ...sayAbout(one)].join(" · ")}
          </ListRowDescription>
        ))}
      </ListRowContent>
    </ListRowLink>
  );
}

/** Every class still to give the test: a school's own, or a town's under each school. */
export function ClassesLeft({ page }: Props) {
  const t = useExtracted();

  const {
    progress: { left, rows },
    round: { isTown },
  } = page;

  const bySchool = Map.groupBy(left, ({ schoolId }) => schoolId);

  return (
    left.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Over the classes that didn't give a test everyone was asked to give.",
            message: "Haven’t given it yet",
          })}
        </PageSectionTitle>
        <ListGroup>
          {isTown
            ? rows.map((school) => {
                const own = bySchool.get(school.id);
                return own && <SchoolRow key={school.id} left={own} page={page} school={school} />;
              })
            : left.map((one) => <ClassRow key={one.id} left={one} page={page} />)}
        </ListGroup>
      </PageSection>
    )
  );
}

function DoneRow({ row }: { row: Progress["rows"][number] }) {
  const href = getHref(row);

  const body = (
    <>
      <ListRowContent>
        <ListRowTitle>{row.name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {/* The check is drawn inside its box, and ends where the rows do. */}
        <DoneMark className="-me-0.5" />
      </ListRowTrailing>
    </>
  );

  return href ? <ListRowLink href={href}>{body}</ListRowLink> : <ListRow>{body}</ListRow>;
}

/** Who's done, and a town's schools that have no class for it. Never how anyone did. */
export function ClassesDone({ page }: Props) {
  const t = useExtracted();
  const { notIn, rows } = page.progress;
  const done = rows.filter((row) => row.done === row.of);

  return (
    <>
      {done.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Over the classes or schools that gave a test everyone was asked to give.",
              message: "Gave it",
            })}
          </PageSectionTitle>
          <ListGroup>
            {done.map((row) => (
              <DoneRow key={row.id} row={row} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {notIn.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Over the schools of a town that a test isn't for, or with no class of its grades.",
              message: "Not taking part",
            })}
          </PageSectionTitle>
          <ListGroup>
            {notIn.map(({ id, name }) => (
              <ListRowLink href={getTownSchoolPath(id)} key={id}>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
