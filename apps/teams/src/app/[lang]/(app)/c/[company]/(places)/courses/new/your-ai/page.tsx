import { ConnectOwnAi } from "@/components/own-ai/connect-own-ai";
import { SuggestSwitch } from "@/components/own-ai/own-ai-settings";
import { PasteThis } from "@/components/own-ai/paste-this";
import { RefreshOnReturn } from "@/components/own-ai/refresh-on-return";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getOwnAi } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/new/your-ai">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Ask your own AI") };
}

async function YourAi({ params }: Pick<Props, "params">) {
  const [t, { company }, mine] = await Promise.all([getExtracted(), params, getMyCompany(params)]);

  if (!mine) {
    notFound();
  }

  const ai = readyOrMissing(await getOwnAi(company));
  const { connected, proposes } = ai;

  if (connected === null) {
    return (
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title over the ways to connect an AI, such as Claude, to a company.",
            message: "Connect it once",
          })}
        </PageSectionTitle>
        <ConnectOwnAi />
        <RefreshOnReturn />
      </PageSection>
    );
  }

  return (
    <>
      {!proposes && (
        <ListGroup>
          <SuggestSwitch ai={ai} company={company} />
        </ListGroup>
      )}
      <PasteThis
        tool={connected}
        words={t({
          description:
            "What somebody pastes into their own AI, such as Claude, to have it write a course for their company's people. {company} is the company.",
          message:
            "Write a course for the team at {company}, on Zoonk for Teams. Look at our teams and the courses we have, ask me which document it comes from and who needs it, then write every lesson and give me the link to approve it.",
          values: { company: mine.name },
        })}
      />
    </>
  );
}

async function YourAiPart({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, NEW_COURSE_PATH), label: t("New course") }}
      className="gap-10"
      title={t({
        description:
          "Title of the page with a request to paste into your own AI, such as Claude, so it writes a new course. “Ask” is asking it to do something, never asking it a question.",
        message: "Ask your own AI",
      })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <YourAi params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function YourAiPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <YourAiPart params={params} />
    </Suspense>
  );
}
