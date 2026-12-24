import { getCompanyPath } from "@/lib/company-paths";
import { getSituations, getTeamPractice } from "@/lib/my-practice";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { MessagesSquareIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { PracticePrice } from "./practice-price";
import { ReadySituationRow } from "./ready-situation-row";

type Yours = Extract<
  Awaited<ReturnType<typeof getSituations>>,
  { status: "ready" }
>["data"]["yours"];

async function SituationRow({
  company,
  practiced,
  situation: { id, isDraft, title },
}: {
  company: string;
  /** Only for whoever may see it. */
  practiced?: { done: number; given: number };
  situation: Yours[number];
}) {
  const t = await getExtracted();
  const { done, given } = practiced ?? { done: 0, given: 0 };

  return (
    <ListRowLink
      end={
        <ListRowTrailing>
          {given > 0 && (
            <>
              <Meter as="span" className="hidden w-28 sm:block">
                <MeterFill as="span" className="bg-success" share={done / given} />
              </Meter>
              {t({
                description:
                  "How many people practiced a conversation, of everybody who was given it: 9 of 12.",
                message: "{done} of {given}",
                values: { done: String(done), given: String(given) },
              })}
            </>
          )}
          {isDraft &&
            t({
              description: "Beside a conversation to practice that isn't ready to give yet.",
              message: "Draft",
            })}
          <RowChevron />
        </ListRowTrailing>
      }
      href={getCompanyPath(company, `/practice/situation/${id}`)}
    >
      <ListRowIcon>
        <MessagesSquareIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

/** What the company wants its people ready for, and ours that it doesn't use yet. For whoever writes. */
export async function CompanySituations({ company }: { company: string }) {
  const [t, found, team] = await Promise.all([
    getExtracted(),
    getSituations(company),
    getTeamPractice(company),
  ]);

  if (found.status !== "ready") {
    return null;
  }

  const { costs, ready, yours } = found.data;
  const practiced = team.status === "ready" ? team.data.situations : [];

  return (
    <>
      {yours.length > 0 && (
        <PageSection>
          <PageSectionHeader>
            <PageSectionTitle>
              {t({
                description: "Title over the conversations to practice that the company wrote.",
                message: "Your company’s",
              })}
            </PageSectionTitle>
            <span className="text-muted-foreground text-sm">
              <PracticePrice {...costs} />
            </span>
          </PageSectionHeader>
          <ListGroup>
            {yours.map((situation) => (
              <SituationRow
                company={company}
                key={situation.id}
                practiced={practiced.find(({ id }) => id === situation.id)}
                situation={situation}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
      {ready.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over the conversations to practice that Zoonk already wrote.",
              message: "Ready to use",
            })}
          </PageSectionTitle>
          <ListGroup className="sm:grid sm:grid-cols-2 sm:gap-x-12 sm:[&>*:nth-child(2)]:border-t-0">
            {ready.map(({ id, title }) => (
              <ReadySituationRow company={company} id={id} key={id} title={title} />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
