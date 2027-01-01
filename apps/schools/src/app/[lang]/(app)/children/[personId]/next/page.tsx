import { nameNextDay } from "@/components/family/child-doors";
import { ChildPageFrame, type OwnChild } from "@/components/family/child-page";
import { ReadAloudButton } from "@/components/family/read-aloud-button";
import { type PictureKind, getKindPicture } from "@/components/look/kind-stickers";
import { KindPicture } from "@/components/look/picture";
import { ThingHead } from "@/components/look/thing-head";
import { TestDays } from "@/components/tests/use-test-days";
import { getChildPath } from "@/lib/family-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/children/[personId]/next">;

const KINDS = {
  closed: "home",
  event: "plan",
  test: "test",
  work: "lesson",
} as const satisfies Record<OwnChild["child"]["coming"][number]["kind"], PictureKind>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A family's page about one child.", message: "Your child" }) };
}

/** What's due, what to be ready for and the days without school, soonest first. */
async function NextDays({ child }: Pick<OwnChild, "child">) {
  const [t, locale, title] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    nameNextDay(child),
  ]);

  const { coming, id, languages, name, today } = child;

  const things = coming.map(({ name: called, title: own, ...thing }) => ({
    ...thing,
    title: own ?? (called ? readName({ language: locale, languages, name: called }) : ""),
  }));

  return (
    <PlaceChildPage
      action={
        things.length > 0 && (
          <ReadAloudButton language={locale} lines={[title, ...things.map((one) => one.title)]} />
        )
      }
      back={{ href: getChildPath(id), label: name }}
      header={
        <ThingHead art={<KindPicture className="size-full" kind="giveWork" />} title={title} />
      }
      measure="column"
    >
      {things.length > 0 ? (
        <ListGroup>
          {things.map(({ day, kind, opensOn, picture, title: own }) => (
            <PictureRow
              key={`${day}-${kind}-${own}`}
              picture={picture ?? getKindPicture(KINDS[kind])}
              title={own}
            >
              {day === today.day ? (
                t("Today")
              ) : (
                <TestDays day={day} opensOn={opensOn} today={today.day} />
              )}
            </PictureRow>
          ))}
        </ListGroup>
      ) : (
        <p className="text-muted-foreground text-base">
          {t({
            description: "On a student's Today when no test or school event is near.",
            message: "Nothing coming up",
          })}
        </p>
      )}
    </PlaceChildPage>
  );
}

export default function NextPage({ params }: Props) {
  return (
    <ChildPageFrame
      renderPage={({ child }) => <NextDays child={child} />}
      params={params}
      toPath={getChildPath}
    />
  );
}
