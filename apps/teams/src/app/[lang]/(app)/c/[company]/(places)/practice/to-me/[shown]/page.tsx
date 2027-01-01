import { FreshVisit } from "@/components/app/fresh-visit";
import { AnswerShown } from "@/components/practice/answer-shown";
import { getCompanyPath } from "@/lib/company-paths";
import { SHOWN_FROM_PARAM, getPersonPath } from "@/lib/lead-paths";
import { getShownPractice } from "@/lib/my-practice";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getFirstName } from "@zoonk/utils/first-name";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/to-me/[shown]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Shown to you") };
}

async function findShown({ params }: Pick<Props, "params">) {
  const { company, shown: shownId } = await params;
  const found = await getShownPractice({ company, shownId });
  return found.status === "ready" ? { company, shown: found.data } : missing();
}

async function Title({ params }: Pick<Props, "params">) {
  const [t, { shown }] = await Promise.all([getExtracted(), findShown({ params })]);

  return t({
    description:
      "Title of a practice a colleague showed the reader: {name} is the colleague and {other} the invented person they talked to, as in “Marcus with Diane”.",
    message: "{name} with {other}",
    values: { name: getFirstName(shown.by.name), other: getFirstName(shown.words.person.name) },
  });
}

async function Shown({ params }: Pick<Props, "params">) {
  const { company, shown } = await findShown({ params });

  return (
    <FreshVisit>
      <AnswerShown company={company} key={shown.id} shown={shown} />
    </FreshVisit>
  );
}

async function getBack({ params, searchParams }: Props) {
  const [t, { company }, query] = await Promise.all([getExtracted(), params, searchParams]);
  const from = query[SHOWN_FROM_PARAM];

  if (from === "team") {
    return {
      href: getCompanyPath(company, "/team"),
      label: t({ description: "The page of the team somebody leads.", message: "Team" }),
    };
  }

  if (from === "person") {
    const { shown } = await findShown({ params });
    return { href: getPersonPath(company, shown.by.id), label: shown.by.name };
  }

  return {
    href: getCompanyPath(company, "/practice"),
    label: t({
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Opened(props: Props) {
  const { params } = props;

  return (
    <PlaceChildPage back={await getBack(props)} title={<Title params={params} />}>
      <Shown params={params} />
    </PlaceChildPage>
  );
}

export default function ShownToMePage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Opened {...props} />
    </Suspense>
  );
}
