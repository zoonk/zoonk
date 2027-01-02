import { QuietLine } from "@/components/practice/practice-parts";
import { SaidBack } from "@/components/practice/said-back";
import { SeenAnswer } from "@/components/practice/seen-answer";
import { ShownUntil } from "@/components/practice/shown-until";
import { ShownWords } from "@/components/practice/shown-words";
import { TakeBackButton } from "@/components/practice/take-back-button";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyShown } from "@/lib/my-practice";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getFirstName } from "@zoonk/utils/first-name";
import { EyeIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/shown/[shown]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Shown") };
}

async function findShown({ params }: Pick<Props, "params">) {
  const { company, shown: shownId } = await params;
  const mine = await getMyShown(company);
  const found = mine.status === "ready" ? mine.data.shown.find(({ id }) => id === shownId) : null;
  return found ? { company, ...found } : missing();
}

async function Title({ params }: Pick<Props, "params">) {
  const [t, { answer, to }] = await Promise.all([getExtracted(), findShown({ params })]);
  const name = getFirstName(to.name);

  return answer
    ? t("{name} answered you", { name })
    : t({
        description: "Title of a practice the reader showed a colleague. {name} is the colleague.",
        message: "Shown to {name}",
        values: { name },
      });
}

async function Shown({ params }: Pick<Props, "params">) {
  const { answer, answerLine, company, id, to, until, words } = await findShown({ params });

  return (
    <>
      {answer && <SeenAnswer company={company} shownId={id} />}
      <ShownWords
        answer={answer && <SaidBack by={to} words={answer} />}
        answerLine={answerLine}
        words={words}
      />
      <div className="max-w-column mx-auto flex w-full flex-wrap items-center justify-between gap-3">
        <QuietLine icon={<EyeIcon aria-hidden="true" />}>
          <ShownUntil name={getFirstName(to.name)} until={until} />
        </QuietLine>
        <TakeBackButton company={company} shownId={id} />
      </div>
    </>
  );
}

async function Opened({ params }: Props) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{
        href: getCompanyPath(company, "/practice"),
        label: t({
          description:
            "[noun] The page of calls and chats somebody practices before the real ones.",
          message: "Practice",
        }),
      }}
      title={<Title params={params} />}
    >
      <Shown params={params} />
    </PlaceChildPage>
  );
}

export default async function ShownPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton
          back={t({
            description:
              "[noun] The page of calls and chats somebody practices before the real ones.",
            message: "Practice",
          })}
        />
      }
    >
      <Opened {...props} />
    </Suspense>
  );
}
