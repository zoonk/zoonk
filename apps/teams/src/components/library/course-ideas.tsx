"use client";

import { type WritingCost, useWritingPrice } from "@/components/courses/writing-price";
import { useIdeasTitle, useShelfKinds } from "@/components/shelves";
import { getCompanyPath } from "@/lib/company-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PenLineIcon } from "lucide-react";
import { carryNeed } from "./carried-need";

/** Nobody wrote these yet, so none looks like a course that's there, and the price comes before the press. */
export function CourseIdeas({
  company,
  cost,
  most,
}: {
  company: string;
  cost: WritingCost;
  most?: number;
}) {
  const toPrice = useWritingPrice(cost);
  const { ideas } = useShelfKinds();

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{useIdeasTitle()}</PageSectionTitle>
        <span className="text-muted-foreground text-sm">{toPrice()}</span>
      </PageSectionHeader>
      <ListGroup>
        {ideas.slice(0, most).map((idea) => (
          <ListRowLink
            href={getCompanyPath(company, NEW_COURSE_PATH)}
            key={idea}
            onClick={() => carryNeed(idea)}
          >
            <ListRowIcon>
              <PenLineIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{idea}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}
