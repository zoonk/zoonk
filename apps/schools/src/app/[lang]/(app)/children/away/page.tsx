import { SignInGate } from "@/components/app/sign-in-gate";
import { Door, Doors } from "@/components/look/doors";
import { AWAY_PATH, getAwayPath } from "@/lib/family-paths";
import { getChildren } from "@zoonk/core/schools/families/get-family";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Asks a parent which of their children won't come to school or comes later.",
    message: "Who’s away or late?",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Children() {
  const children = await getChildren();

  if (children.status !== "ready") {
    return <SignInGate next={AWAY_PATH} />;
  }

  return (
    <Doors>
      {children.data
        .filter(({ nextClassDay }) => nextClassDay !== null)
        .map(({ fullName, id, name }) => (
          <Door
            art={<PersonFace isNamed person={{ id, name: fullName }} size="80cqw" />}
            key={id}
            open={{ href: getAwayPath(id) }}
            title={name}
          />
        ))}
    </Doors>
  );
}

export default async function WhoIsAwayPage() {
  const [t, title] = await Promise.all([getExtracted(), getTitle()]);

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      className="gap-7"
      measure="column"
      title={title}
    >
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-40 rounded-xl" />}>
        <Children />
      </Suspense>
    </PlaceChildPage>
  );
}
