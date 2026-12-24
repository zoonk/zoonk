import { getCompanyPath } from "@/lib/company-paths";
import { OWN_COURSES_PATH } from "@/lib/library-paths";
import { getWhoLearnsAlone } from "@/lib/my-library";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { UsersIcon } from "lucide-react";
import { useWhoTitle, useWhoWords } from "./who-words";

type Seen = Extract<Awaited<ReturnType<typeof getWhoLearnsAlone>>, { status: "ready" }>["data"];

function Row({
  company,
  mayChange,
  who,
}: {
  company: string;
  mayChange: boolean;
  who: Seen["who"];
}) {
  const title = useWhoTitle();
  const words = useWhoWords();

  const inside = (
    <>
      <ListRowIcon>
        <UsersIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </>
  );

  return (
    <ListGroup>
      {mayChange ? (
        <ListRowLink
          end={
            <ListRowTrailing>
              {words[who]}
              <RowChevron />
            </ListRowTrailing>
          }
          href={getCompanyPath(company, OWN_COURSES_PATH)}
        >
          {inside}
        </ListRowLink>
      ) : (
        <ListRow>
          {inside}
          <ListRowTrailing>{words[who]}</ListRowTrailing>
        </ListRow>
      )}
    </ListGroup>
  );
}

/** Whoever only writes courses sees it, and whoever runs the company opens it. */
export async function WhoRow({ company, mayChange }: { company: string; mayChange: boolean }) {
  const seen = await getWhoLearnsAlone(company);

  return seen.status === "ready" ? (
    <Row company={company} mayChange={mayChange} who={seen.data.who} />
  ) : null;
}
