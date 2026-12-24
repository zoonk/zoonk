import { OwnAiSwitches } from "@/components/own-ai/own-ai-switches";
import { PasteThis } from "@/components/own-ai/paste-this";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getOwnAi } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { AIToolIcon } from "@zoonk/ui/components/ai-tool-icon";
import { getClaudeInstallUrl } from "@zoonk/utils/company-ai-tools";
import { ExternalLinkIcon, PlugIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

const CLAUDE = "Claude";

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

  return (
    <>
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title over the ways to connect an AI, such as Claude, to a company.",
            message: "Connect it once",
          })}
        </PageSectionTitle>
        <ListGroup>
          <a
            className={LIST_ROW_INTERACTIVE_CLASS}
            href={getClaudeInstallUrl(MCP_URL)}
            rel="noreferrer"
            target="_blank"
          >
            <ListRowIcon>
              <AIToolIcon className="size-4" kind="claude" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{CLAUDE}</ListRowTitle>
            </ListRowContent>
            <ExternalLinkIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0 self-center"
            />
            <span className="sr-only">{t("Opens in a new tab")}</span>
          </a>
          <ListRow>
            <ListRowIcon>
              <PlugIcon />
            </ListRowIcon>
            <ListRowContent className="py-2.5">
              <ListRowTitle>{t("ChatGPT, Grok, Muse and others")}</ListRowTitle>
              <ListRowDescription>
                {t({
                  description:
                    "How to connect an AI: add this address in its settings for connections. {address} is the address.",
                  message: "Add a connector with this address: {address}",
                  values: { address: MCP_URL },
                })}
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
        </ListGroup>
      </PageSection>
      <OwnAiSwitches ai={ai} company={company} />
      <PasteThis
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
