"use client";

import { ClassCircle } from "@/components/look/class-circle";
import { getClassWorkPath, getTestPath } from "@/lib/school-paths";
import { getTownSchoolPath } from "@/lib/town-paths";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { useClassesDone } from "./use-classes-done";

type Progress = NonNullable<RoundPage["progress"]>;
type Row = Progress["rows"][number];

const ART = "88cqw";

/** Where whoever leads a school reads what a class did. A town's office never opens one. */
function getHref({ assignmentIds, id }: Pick<Row, "assignmentIds" | "id">) {
  const [only, ...more] = assignmentIds;
  return only && (more.length > 0 ? getClassWorkPath(id) : getTestPath(only));
}

function Crest({ school }: { school: RoundPage["schools"][number] | undefined }) {
  return (
    <span className="block" style={{ height: ART, width: ART }}>
      {school && <SchoolCrest className="size-full text-2xl" school={school} />}
    </span>
  );
}

/**
 * Every class that has the test, or a town's schools: a check on who took it, and nothing beside who hasn't. Never whose
 * class it is, and never how anyone did.
 */
export function RoundClasses({ page }: { page: RoundPage & { progress: Progress } }) {
  const t = useExtracted();
  const sayDone = useClassesDone();

  const {
    progress: { notIn, rows },
    round: { isTown },
    schools,
  } = page;

  const find = (id: string) => schools.find((school) => school.id === id);

  return (
    <>
      <PictureCards>
        {rows.map((row) => {
          const isDone = row.done === row.of;
          const href = isTown ? getTownSchoolPath(row.id) : getHref(row);

          return (
            <PictureCard
              art={
                isTown ? (
                  <Crest school={find(row.id)} />
                ) : (
                  <ClassCircle isNamed name={row.name} size={ART} />
                )
              }
              key={row.id}
              open={href ? { href } : undefined}
              state={isDone ? "done" : "ready"}
              title={row.name}
            >
              {isTown && !isDone && sayDone(row)}
            </PictureCard>
          );
        })}
      </PictureCards>
      {notIn.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Over the schools of a town that a test isn't for, or with no class of its grades.",
              message: "Not taking part",
            })}
          </PageSectionTitle>
          <PictureCards>
            {notIn.map(({ id, name }) => (
              <PictureCard
                art={<Crest school={find(id)} />}
                key={id}
                open={{ href: getTownSchoolPath(id) }}
                title={name}
              />
            ))}
          </PictureCards>
        </PageSection>
      )}
    </>
  );
}
