import { FreshVisit } from "@/components/app/fresh-visit";
import { PickOrJoin } from "@/components/practice/pick-or-join";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPractices } from "@/lib/my-practice";
import {
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { MessagesSquareIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/together">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Practice with a colleague") };
}

/** Everything somebody may practice, to pick one for two, and the way into one a colleague opened. */
async function Together({ params }: Props) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);
  const found = await getMyPractices(company);
  const { given, open } = found.status === "ready" ? found.data : { given: [], open: [] };

  const conversations = [
    ...given.map(({ situationId, title, workId }) => ({
      href: `/practice/${situationId}/colleague?work=${workId}`,
      id: workId,
      title,
    })),
    ...open.map(({ id, title }) => ({ href: `/practice/${id}/colleague`, id, title })),
  ];

  return (
    <TaskFrame
      exitHref={getCompanyPath(company, "/practice")}
      headerTitle={t("Practice with a colleague")}
    >
      <FreshVisit>
        <PickOrJoin
          company={company}
          title={conversations.length > 0 ? t("Which one?") : t("Nothing to practice yet")}
        >
          {conversations.map(({ href, id, title }) => (
            <ListRowLink href={getCompanyPath(company, href)} key={id}>
              <ListRowIcon>
                <MessagesSquareIcon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{title}</ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          ))}
        </PickOrJoin>
      </FreshVisit>
    </TaskFrame>
  );
}

export default function TogetherPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Together {...props} />
    </Suspense>
  );
}
