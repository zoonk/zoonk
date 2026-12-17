"use client";

import { CalendarClockIcon, HourglassIcon, RotateCcwIcon, TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Disclosure } from "../_components/disclosure";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";

function IntroRow({
  description,
  icon,
  title,
}: {
  description: string;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <ListRow>
      <ListRowLeading>
        <ListRowIcon>{icon}</ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>{description}</ListRowDescription>
      </ListRowContent>
    </ListRow>
  );
}

/** How a review picks its questions, behind one row, for the learner who asks. */
export function ReviewIntro() {
  const t = useExtracted();

  return (
    <ListGroup>
      <Disclosure
        icon={
          <ListRowIcon>
            <RotateCcwIcon />
          </ListRowIcon>
        }
        title={t("How reviews work")}
      >
        <ListGroup>
          <IntroRow
            description={t("Each idea you study comes back right before you’d start to forget it.")}
            icon={<HourglassIcon />}
            title={t("Just before you forget")}
          />
          <IntroRow
            description={t(
              "Get it right and it returns in days, then weeks, then months. Miss it and it’s back sooner.",
            )}
            icon={<CalendarClockIcon />}
            title={t("Right answers wait longer")}
          />
          <IntroRow
            description={t("Ten questions at most, even after days away.")}
            icon={<TimerIcon />}
            title={t("Always short")}
          />
        </ListGroup>
      </Disclosure>
    </ListGroup>
  );
}
