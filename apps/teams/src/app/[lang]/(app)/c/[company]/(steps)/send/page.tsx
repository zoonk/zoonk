import { FreshVisit } from "@/components/app/fresh-visit";
import { ConfirmingPayment } from "@/components/billing/confirming-payment";
import { SendToChat } from "@/components/send/send-to-chat";
import { type Sending } from "@/components/send/sending";
import { StepPage } from "@/components/steps/step-page";
import { getOffer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getSituation } from "@/lib/my-practice";
import { getTraining } from "@/lib/my-trainings";
import { PEOPLE_PARAM, getSendPath } from "@/lib/send-paths";
import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/send">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Send a link") };
}

function toText(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

async function readSending({
  company,
  situationId,
  trainingId,
}: {
  company: string;
  situationId: string | null;
  trainingId: string | null;
}): Promise<Sending | null> {
  if (trainingId) {
    const seen = await getTraining({ company, trainingId });

    if (seen.status !== "ready" || seen.data.state !== "ready") {
      return null;
    }

    const { editions, situation, title } = seen.data;
    const lessons = editions[0]?.lessons ?? [];

    return {
      lessons: {
        count: lessons.length,
        minutes: lessons.reduce((sum, lesson) => sum + lesson.minutes, 0),
        // A law's course is ours, and its page shows every lesson beside what the law asks.
        path: lessons.length > 0 ? `/courses/${trainingId}/draft` : `/required/${trainingId}`,
      },
      practice: situation && { id: situation.id, title: situation.title },
      title,
      what: { kind: "training", trainingId },
    };
  }

  const seen = situationId ? await getSituation({ company, situationId, workId: null }) : null;

  return seen?.status === "ready" && situationId
    ? {
        lessons: null,
        practice: { id: situationId, title: seen.data.title },
        title: seen.data.title,
        what: { kind: "situation", situationId },
      }
    : null;
}

/** For whoever runs the company: a course or a conversation, its price and the message for the group. */
async function Send({ params, searchParams }: Props) {
  const [company, query] = await Promise.all([getMyCompany(params), searchParams]);

  if (company?.role !== "owns" && company?.role !== "runs") {
    notFound();
  }

  const [sending, offer] = await Promise.all([
    readSending({
      company: company.address,
      situationId: toText(query.situation),
      trainingId: toText(query.training),
    }),
    getOffer(params),
  ]);

  if (!sending) {
    notFound();
  }

  const people = Number(toText(query[PEOPLE_PARAM])) || null;
  const next = getCompanyPath(company.address, getSendPath(sending.what, people ?? undefined));

  return (
    <FreshVisit>
      <SendToChat
        company={company}
        confirming={
          query[PAID_PARAM] && !offer.isPaying ? (
            <ConfirmingPayment company={company.address} next={next} />
          ) : null
        }
        offer={offer}
        people={people}
        sending={sending}
      />
    </FreshVisit>
  );
}

export default function SendPage(props: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Send {...props} />
    </Suspense>
  );
}
