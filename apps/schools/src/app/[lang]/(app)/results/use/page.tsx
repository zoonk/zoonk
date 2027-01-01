import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getUsePath, readUseSquare } from "@/components/results/results-path";
import { getResultsTitle } from "@/components/results/results-title";
import { SquareReadout } from "@/components/results/square-readout";
import { UsageSquareView } from "@/components/results/usage-square-view";
import { getClassReportPath } from "@/lib/class-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getUseSquare } from "@zoonk/core/schools/results/get-results";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getExtracted, getFormatter } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/results/use">;

export { getResultsMetadata as generateMetadata } from "@/components/results/results-title";

async function Square({ searchParams }: Pick<Props, "searchParams">) {
  const asked = readUseSquare(await searchParams) ?? notFound();
  const { isTown, month, schoolId } = asked;

  const [t, answer, areas, label, locale, format] = await Promise.all([
    getExtracted(),
    getUseSquare(asked),
    getMyAreas({ schoolId }),
    getResultsTitle(),
    getAppLocale(),
    getFormatter(),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next="/results" />;
  }

  const { grade, languages, parts, share, students, subject } =
    readyOrMissing(answer) ?? notFound();

  const say = (name: typeof grade.name) => readName({ language: locale, languages, name });

  return (
    <PlaceChildPage
      back={{ href: getUsePath(month), label }}
      readout={
        share !== null && (
          <SquareReadout
            under={t({
              description:
                "Under a share of a grade's students, such as “77%”: they finished or handed in some work that month.",
              message: "did some work",
            })}
            value={format.number(share, { maximumFractionDigits: 0, style: "percent" })}
          />
        )
      }
      subtitle={
        <FactSegments
          facts={[
            say(grade.name),
            formatIsoDate({ isoDate: month, locale, role: "sentenceMonth", today: month }),
            students
              ? t("{count, plural, one {# student} other {# students}}", { count: students })
              : null,
          ]}
        />
      }
      title={say(subject.name)}
    >
      <UsageSquareView
        isTown={isTown}
        parts={parts}
        toPath={
          isTown || !areas.work
            ? {}
            : Object.fromEntries(parts.map(({ id }) => [id, getClassReportPath(id)]))
        }
      />
    </PlaceChildPage>
  );
}

export default async function UsageSquarePage({ searchParams }: Props) {
  return (
    <ListPage back={{ href: getUsePath(), label: await getResultsTitle() }}>
      <Square searchParams={searchParams} />
    </ListPage>
  );
}
