"use client";

import { useChange } from "@/components/use-change";
import { countLooseRecordsAction } from "@/lib/actions/required-actions";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type Requirement } from "./part-words";

function LooseRow({
  company,
  loose: { people, title },
  required: { id: trainingId, title: course },
}: {
  company: string;
  loose: Requirement["loose"][number];
  required: Requirement;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const why = t({
    description:
      "Kept on a record of an old training, once somebody at the company said which course it counts for. {course} is that course.",
    message: "Counts for {course}",
    values: { course },
  });

  const count = () =>
    change(() => countLooseRecordsAction({ company, input: { title, trainingId, why } }), {
      onReady: ({ added }) =>
        showSuccessToast(
          t({
            description: "Records of an old training were just counted for a course.",
            message: "{count, plural, one {# record counts now} other {# records count now}}",
            values: { count: added },
          }),
        ),
    });

  return (
    <ListRow className="items-center">
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>
          {t("{count, plural, one {# person} other {# people}}", { count: people })}
        </ListRowDescription>
      </ListRowContent>
      <Button busy={pending} onClick={count} size="sm" variant="outline">
        {t({
          description:
            "A button. Beside records of an old training, on the page of a course: they're of this one, so whoever has them took it.",
          message: "Count them",
        })}
      </Button>
    </ListRow>
  );
}

/** Kept by their own name from before this course was on the company's list. */
export function LooseRecords({ company, required }: { company: string; required: Requirement }) {
  const t = useExtracted();

  return (
    required.loose.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Over records of old trainings, on the page of a course that may be the same one.",
            message: "Do these count for this one?",
          })}
        </PageSectionTitle>
        <ListGroup>
          {required.loose.map((loose) => (
            <LooseRow company={company} key={loose.title} loose={loose} required={required} />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
