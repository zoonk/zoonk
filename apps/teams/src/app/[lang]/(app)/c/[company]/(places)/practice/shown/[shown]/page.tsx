import { QuietLine } from "@/components/practice/practice-parts";
import { SeenAnswer } from "@/components/practice/seen-answer";
import { ShownUntil } from "@/components/practice/shown-until";
import { ShownWords } from "@/components/practice/shown-words";
import { TakeBackButton } from "@/components/practice/take-back-button";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyShown } from "@/lib/my-practice";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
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

  return answer
    ? t("{name} answered you", { name: to })
    : t({
        description: "Title of a practice the reader showed a colleague. {name} is the colleague.",
        message: "Shown to {name}",
        values: { name: to },
      });
}

async function Shown({ params }: Pick<Props, "params">) {
  const { answer, answerLine, company, id, to, until, words } = await findShown({ params });

  return (
    <>
      {answer && <SeenAnswer company={company} shownId={id} />}
      <ShownWords
        answer={
          answer && (
            <div className="ring-border flex flex-col gap-2 rounded-2xl p-5 ring-1 ring-inset">
              <span className="text-sm font-semibold">{to}</span>
              <p className="text-lg leading-7 wrap-break-word whitespace-pre-wrap">{answer}</p>
            </div>
          )
        }
        answerLine={answerLine}
        lines={words.lines}
      />
      <QuietLine icon={<EyeIcon aria-hidden="true" />}>
        <ShownUntil name={to} until={until} />
      </QuietLine>
      <TakeBackButton company={company} shownId={id} />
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
