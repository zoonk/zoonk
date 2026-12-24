import { EmptyPlace } from "@/components/app/empty-place";
import { getDocuments } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getCourseFromPath, getDocumentPath } from "@/lib/training-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CircleAlertIcon, FileTextIcon, GlobeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { AddDocument } from "./add-document";
import { DocumentMenu } from "./document-menu";

type Document = Extract<
  Awaited<ReturnType<typeof getDocuments>>,
  { status: "ready" }
>["data"][number];

/** What a document's second line says: what went wrong with it, or the courses that change when it does. */
function useDocumentLine({ courses, isReading, problem, unreadPages }: Document): string | null {
  const t = useExtracted();

  if (isReading) {
    return t("Being read");
  }

  if (problem === "pagesUnread" && unreadPages.length > 0) {
    return t({
      description:
        "Under a file with pages nobody can read, such as a blurry scan. {pages} lists their numbers.",
      message: "Can’t read {count, plural, one {page {pages}} other {pages {pages}}}",
      values: { count: unreadPages.length, pages: unreadPages.join(", ") },
    });
  }

  if (problem === "empty") {
    return t("There are no words in it to read");
  }

  if (problem) {
    return t("Couldn’t be read");
  }

  return courses.length > 0 ? courses.map(({ title }) => title).join(", ") : null;
}

function MakeCourse({ company, documentId }: { company: string; documentId: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={buttonVariants({ size: "sm", variant: "outline" })}
      href={getCourseFromPath(company, documentId)}
    >
      {t({
        description: "[button] Beside a document no course was written from yet.",
        message: "Make a course",
      })}
    </LearnLink>
  );
}

function DocumentRow({ company, document }: { company: string; document: Document }) {
  const t = useExtracted();
  const line = useDocumentLine(document);
  const { id, isFile, isReading, pages, problem, title } = document;
  const Icon = isFile ? FileTextIcon : GlobeIcon;

  return (
    <ListRowLinkWithAction
      action={
        <>
          {line === null && <MakeCourse company={company} documentId={id} />}
          <DocumentMenu company={company} document={document} />
        </>
      }
      href={getDocumentPath({ company, documentId: id })}
    >
      <ListRowIcon>
        {isReading && <Spinner />}
        {!isReading && problem && <CircleAlertIcon className="text-warning" />}
        {!isReading && !problem && <Icon />}
      </ListRowIcon>
      <ListRowContent className={line ? "py-2.5" : undefined}>
        <ListRowTitle>{title}</ListRowTitle>
        {line && <ListRowDescription>{line}</ListRowDescription>}
      </ListRowContent>
      {pages !== null && (
        <ListRowTrailing className="max-sm:hidden">
          {t("{count, plural, one {# page} other {# pages}}", { count: pages })}
        </ListRowTrailing>
      )}
    </ListRowLinkWithAction>
  );
}

/** Beside the title once there are some. The first ones are added from the empty page. */
export async function AddToDocuments({ company }: { company: string }) {
  const documents = readyOrMissing(await getDocuments(company));
  return documents.length > 0 && <AddDocument company={company} />;
}

/** What the company's courses come from, and which ones change when each does. */
export async function Documents({ company }: { company: string }) {
  const [t, documents] = await Promise.all([
    getExtracted(),
    getDocuments(company).then(readyOrMissing),
  ]);

  if (documents.length === 0) {
    return (
      <EmptyPlace icon={FileTextIcon} title={t("No documents yet")}>
        <AddDocument company={company} isFirst />
      </EmptyPlace>
    );
  }

  return (
    <>
      <ListGroup>
        {documents.map((document) => (
          <DocumentRow company={company} document={document} key={document.id} />
        ))}
      </ListGroup>
      {documents.some(({ isReading }) => isReading) && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </>
  );
}
