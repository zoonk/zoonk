"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { getMinimumShare } from "../writing/minimum-points";
import { PointsMeter, PointsReadout } from "../writing/points-readout";
import { WrittenStandingLine } from "../writing/written-standing";
import {
  type ScorePart,
  type Subjects,
  type WrittenPart,
  findSubject,
  getPartName,
  useScoreText,
} from "./lead-score";
import { type Preparation } from "./use-preparation-parts";

const PERCENT = 100;
const UNMEASURED = "–";

/** Where the scale ends, which a percent has without the exam giving one. */
function getScaleEnd({ max, scale }: Pick<ScorePart, "max" | "scale">): number | null {
  return scale === "percent" && max === null ? PERCENT : max;
}

export function LeadScore({ part }: { part: ScorePart }) {
  const scoreText = useScoreText();
  const { decimals, max, name, range, written } = part;
  const end = getScaleEnd(part);

  return (
    <div className="flex flex-col gap-2" data-slot="lead-score">
      <span className="text-sm font-medium">{name}</span>
      {max === null ? (
        <BigQuantity>{scoreText(part)}</BigQuantity>
      ) : (
        <PointsReadout decimals={decimals} max={max} range={range} />
      )}
      {end !== null && (
        <PointsMeter
          max={end}
          minimumShare={
            written?.minimum ? getMinimumShare({ max: end, minimum: written.minimum }) : null
          }
          range={range}
        />
      )}
      {written && <WrittenStandingLine part={written} />}
    </div>
  );
}

/** An exam's written test the big number leaves out or adds up, which opens where it's practiced. */
function WrittenRow({
  part,
  subjectHref,
  subjects,
}: {
  part: WrittenPart;
  subjectHref: (key: string) => string;
  subjects: Subjects;
}) {
  const t = useExtracted();
  const scoreText = useScoreText();
  const subject = findSubject({ part, subjects });
  const { range } = part;

  const content = (
    <ListRowBody>
      <ListRowContent>
        <ListRowTitle>{getPartName({ part, subjects })}</ListRowTitle>
        <ListRowDescription className="empty:hidden">
          <WrittenStandingLine part={part} />
        </ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>
        {range ? (
          scoreText({ decimals: part.decimals, max: part.max, range })
        ) : (
          <>
            <span aria-hidden="true">{UNMEASURED}</span>
            <span className="sr-only">{t("Not measured yet")}</span>
          </>
        )}
      </ListRowTrailing>
    </ListRowBody>
  );

  return subject ? (
    <ListRowLink href={subjectHref(subject.key)}>{content}</ListRowLink>
  ) : (
    <ListRow>{content}</ListRow>
  );
}

/** The exam's written tests, but for the one the big number already is. */
export function WrittenRows({
  lead,
  projection,
  subjectHref,
  subjects,
}: {
  lead: ScorePart | null;
  projection: Preparation["writtenProjection"];
  subjectHref: (key: string) => string;
  subjects: Subjects;
}) {
  const written = projection?.parts.filter((part) => part !== lead?.written) ?? [];

  if (written.length === 0) {
    return null;
  }

  return (
    <ListGroup>
      {written.map((part) => (
        <WrittenRow key={part.name} part={part} subjectHref={subjectHref} subjects={subjects} />
      ))}
    </ListGroup>
  );
}
