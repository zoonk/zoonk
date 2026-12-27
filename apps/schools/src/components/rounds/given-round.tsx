"use client";

import { getClassWorkPath, getTestPath } from "@/lib/school-paths";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { useTestDays } from "../tests/use-test-days";
import { GivenRoundMenu } from "./round-menu";
import { WrongKeys } from "./wrong-keys";

type Progress = NonNullable<RoundPage["progress"]>;

/** Where whoever leads a school reads what a class did. A town's office never opens one. */
function getHref({ assignmentIds, id }: Progress["rows"][number]) {
  const [only, ...more] = assignmentIds;
  return only && (more.length > 0 ? getClassWorkPath(id) : getTestPath(only));
}

function ProgressRow({ row }: { row: Progress["rows"][number] }) {
  const t = useExtracted();
  const { done, name, of } = row;
  const href = getHref(row);

  const body = (
    <>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {done === of ? (
          <DoneMark />
        ) : (
          <Meter as="span" className="w-24 sm:w-40">
            <MeterFill as="span" className="bg-success" share={done / of} />
          </Meter>
        )}
        <span className="sr-only">
          {t({
            description: "How many are done, of how many there are.",
            message: "{done, number} of {of, number}",
            values: { done, of },
          })}
        </span>
      </ListRowTrailing>
    </>
  );

  return href ? <ListRowLink href={href}>{body}</ListRowLink> : <ListRow>{body}</ListRow>;
}

/** Classes that finished, of all that have it, then each school or class by name. Never how anyone did. */
export function GivenRound({
  back,
  page,
}: {
  back: { href: string; label: string };
  page: RoundPage & { progress: Progress };
}) {
  const t = useExtracted();
  const showDays = useTestDays();

  const {
    progress: { done, of, rows },
    round: { firstDay, isOver, isTown, lastDay, title, today },
  } = page;

  return (
    <PlaceChildPage
      actions={<GivenRoundMenu page={page} />}
      back={back}
      subtitle={!isOver && lastDay && showDays({ day: lastDay, opensOn: firstDay, today })}
      title={title}
    >
      <div className="flex flex-col gap-3">
        <BigQuantity>
          {t({
            description: "How many classes finished a test, of all that have it.",
            message: "{done, number} of {of, plural, one {# class} other {# classes}}",
            values: { done, of },
          })}
        </BigQuantity>
        <Meter>
          <MeterFill className="bg-success" share={of > 0 ? done / of : 0} />
        </Meter>
      </div>
      <WrongKeys page={page} />
      <PageSection>
        <PageSectionTitle>
          {isTown
            ? t({ description: "The schools of a town.", message: "Schools" })
            : t({ description: "The groups of students a school teaches.", message: "Classes" })}
        </PageSectionTitle>
        <ListGroup>
          {rows.map((row) => (
            <ProgressRow key={row.id} row={row} />
          ))}
        </ListGroup>
      </PageSection>
    </PlaceChildPage>
  );
}
