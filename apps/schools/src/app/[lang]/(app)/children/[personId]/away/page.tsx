import { AwayDays, type AwayReason } from "@/components/family/away-days";
import { ChildPageFrame, type OwnChild } from "@/components/family/child-page";
import { Door, Doors } from "@/components/look/doors";
import { type PictureKind } from "@/components/look/kind-stickers";
import { KindPicture } from "@/components/look/picture";
import { ThingHead } from "@/components/look/thing-head";
import { getAwayPath, getChildPath } from "@/lib/family-paths";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/children/[personId]/away">;

const REASONS = { later: "late", other: "talk", sick: "sick" } as const satisfies Record<
  AwayReason,
  PictureKind
>;

const readReason = (asked: string | string[] | undefined): AwayReason | null =>
  asked === "later" || asked === "other" || asked === "sick" ? asked : null;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[button] Says ahead that a child won't come to school, or comes later.",
      message: "Away or late",
    }),
  };
}

/** Why first, as pictures, then which days. */
async function Away({
  child: { classDays, fullName, id, name, today },
  searchParams,
}: Pick<OwnChild, "child"> & Pick<Props, "searchParams">) {
  const [t, { why }] = await Promise.all([getExtracted(), searchParams]);
  const reason = readReason(why);

  if (reason) {
    return (
      <PlaceChildPage
        back={{
          href: getAwayPath(id),
          label: t({ description: "Back to why a child won't be at school.", message: "Why" }),
        }}
        className="gap-7"
        header={
          <ThingHead
            art={<KindPicture className="size-full" kind={REASONS[reason]} />}
            title={
              reason === "later"
                ? t({
                    description: "Asks a parent on which day their child comes to school later.",
                    message: "Which day?",
                  })
                : t({
                    description: "Asks a parent on which days their child won't be at school.",
                    message: "Which days?",
                  })
            }
          />
        }
        measure="column"
      >
        <AwayDays
          classDays={classDays}
          key={reason}
          name={name}
          personId={id}
          reason={reason}
          today={today.day}
        />
      </PlaceChildPage>
    );
  }

  return (
    <PlaceChildPage
      back={{ href: getChildPath(id), label: name }}
      className="gap-7"
      header={
        <ThingHead
          art={<PersonFace isNamed person={{ id, name: fullName }} size="100cqw" />}
          title={t({
            description:
              "Asks a parent why their child, {name}, won't come to school or comes later.",
            message: "Why is {name} away or late?",
            values: { name },
          })}
        />
      }
      measure="column"
    >
      <Doors>
        <Door
          kind={REASONS.sick}
          open={{ href: `${getAwayPath(id)}?why=sick` }}
          title={t({ description: "Why a child won't be at school.", message: "Sick" })}
        />
        <Door
          kind={REASONS.later}
          open={{ href: `${getAwayPath(id)}?why=later` }}
          title={t({
            description: "A family said their child comes later.",
            message: "Coming later",
          })}
        />
        <Door
          kind={REASONS.other}
          open={{ href: `${getAwayPath(id)}?why=other` }}
          title={t({ description: "Why a child won't be at school.", message: "Something else" })}
        />
      </Doors>
    </PlaceChildPage>
  );
}

export default function AwayPage({ params, searchParams }: Props) {
  return (
    <ChildPageFrame
      renderPage={({ child }) => <Away child={child} searchParams={searchParams} />}
      params={params}
      toPath={getAwayPath}
    />
  );
}
