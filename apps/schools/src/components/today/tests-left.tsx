"use client";

import { getTestPath } from "@/lib/school-paths";
import { type TestsLeft as Left } from "@zoonk/core/schools/rounds/see-tests-left";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { useTookIt } from "../rounds/use-took-it";
import { useTestDays } from "../tests/use-test-days";

/** Enough to ask about in a day. The rest are with the test itself, in Results. */
const MOST_CLASSES = 5;

/** Tests the school gives in many classes, each with the ones that still have to take it and whose they are. */
export function TestsLeft({ tests, today }: Left) {
  const t = useExtracted();
  const sayTook = useTookIt();
  const showDays = useTestDays();

  return tests.map(({ classes, done, lastDay, of, roundId, title }) => (
    <PageSection key={roundId}>
      <PageSectionHeader>
        <PageSectionTitle>{title}</PageSectionTitle>
        <PageSectionDetail>
          <FactSegments
            facts={[showDays({ day: lastDay, opensOn: today, today }), sayTook({ done, of })]}
          />
        </PageSectionDetail>
      </PageSectionHeader>
      <ListGroup>
        {classes.slice(0, MOST_CLASSES).map(({ assignmentId, name, teacher }) => (
          <ListRowLink href={getTestPath(assignmentId)} key={assignmentId}>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
              <ListRowDescription>
                <FactSegments
                  facts={[
                    t({
                      description:
                        "Of a class whose teacher still has to give it a test the school gives in many.",
                      message: "Not given yet",
                    }),
                    teacher,
                  ]}
                />
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        ))}
        {classes.length > MOST_CLASSES && (
          <ListRowLink href="/results">
            <ListRowContent>
              <ListRowTitle>{`+${classes.length - MOST_CLASSES}`}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        )}
      </ListGroup>
    </PageSection>
  ));
}
