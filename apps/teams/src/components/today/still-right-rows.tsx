import { getMyCompany } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { getToKeepRight } from "@/lib/today-reads";
import { getStillRightPath } from "@/lib/training-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { RefreshCwIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** Whoever runs the company has them under "Waiting for you". */
export async function StillRightRows({ params }: { params: Promise<{ company: string }> }) {
  const [t, mine] = await Promise.all([getExtracted(), getMyCompany(params)]);

  if (!mine || runsCompany(mine)) {
    return null;
  }

  const { address: company } = mine;
  const kept = await getToKeepRight(company);

  return (
    kept.length > 0 && (
      <ListGroup>
        {kept.map(({ id: trainingId, title }) => (
          <ListRowLink href={getStillRightPath({ company, trainingId })} key={trainingId}>
            <ListRowIcon>
              <RefreshCwIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
              <ListRowDescription>
                {t({
                  description: "Under a course: asks whether what it teaches is still true.",
                  message: "Is it still right?",
                })}
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    )
  );
}
