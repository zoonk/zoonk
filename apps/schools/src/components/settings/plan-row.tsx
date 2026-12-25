import { type SchoolContract } from "@zoonk/core/schools/plans/see-contract";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { BookOpenIcon } from "lucide-react";
import { getLeftOut, getPlanName } from "./plan-words";

/** The plan a school has and what isn't in it. */
export async function PlanRow({
  children,
  detail,
  plan,
}: {
  /** What ends the row. */
  children: React.ReactNode;
  detail?: React.ReactNode;
  plan: SchoolContract["plan"];
}) {
  const [name, leftOut] = await Promise.all([getPlanName(plan), getLeftOut(plan)]);

  return (
    <ListRow>
      <ListRowIcon>
        <BookOpenIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {leftOut && <ListRowDescription>{leftOut}</ListRowDescription>}
        {detail && <ListRowDescription>{detail}</ListRowDescription>}
      </ListRowContent>
      {children}
    </ListRow>
  );
}
