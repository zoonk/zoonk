import { useExtracted } from "next-intl";

/** Said wherever a company's month reached its limit, so someone's next lessons are on their own plan. */
export function LessonsBack({ company, date }: { company: string; date: string }) {
  const t = useExtracted();

  return t({
    description:
      "Title when a company paid for as many lessons as it wanted to this month. {company} is its name and {date} the day it pays for lessons again, like “January 1”.",
    message: "Lessons from {company} are back on {date}",
    values: { company, date },
  });
}
