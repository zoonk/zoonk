import { SignInGate } from "@/components/app/sign-in-gate";
import { AiChoice } from "@/components/family/ai-choice";
import { FamilyDetails } from "@/components/family/family-details";
import { getChildPath } from "@/lib/family-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getAiChoice, getChildren, getFamily } from "@zoonk/core/schools/families/get-family";
import { FAMILY_LANGUAGES } from "@zoonk/core/schools/messages/family-words/family-words";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/children/[personId]/family">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your family") };
}

/** What `Intl` can only name in English. */
const OWN_NAMES: Partial<Record<string, string>> = { ht: "Kreyòl ayisyen" };

/** Each language by its own name, so nobody looks for "Arabic" in a language they don't read. */
function listLanguages() {
  return FAMILY_LANGUAGES.map((key) => ({
    key,
    name: OWN_NAMES[key] ?? new Intl.DisplayNames([key], { type: "language" }).of(key) ?? key,
  })).toSorted((a, b) => a.name.localeCompare(b.name));
}

async function Details({ params }: Pick<Props, "params">) {
  const [t, { personId }] = await Promise.all([getExtracted(), params]);

  if (!isUuid(personId)) {
    notFound();
  }

  const [answer, children, choice] = await Promise.all([
    getFamily({ personId }),
    getChildren(),
    getAiChoice({ personId }),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getChildPath(personId)} />;
  }

  const family = readyOrMissing(answer);

  const child =
    children.status === "ready" ? children.data.find(({ id }) => id === personId) : null;

  return (
    <PlaceChildPage
      back={{ href: getChildPath(personId), label: child?.name ?? t("Your child") }}
      className="gap-10"
      measure="column"
      title={t("Your family")}
    >
      <FamilyDetails family={family} languages={listLanguages()} personId={personId} />
      {choice.status === "ready" && (
        <AiChoice choice={choice.data} name={child?.name ?? t("Your child")} personId={personId} />
      )}
    </PlaceChildPage>
  );
}

export default async function FamilyPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage
          back={{ href: "/today", label: t("Your child") }}
          measure="column"
          title={t("Your family")}
        >
          <Skeleton aria-hidden="true" className="h-60 rounded-2xl" />
        </PlaceChildPage>
      }
    >
      <Details params={params} />
    </Suspense>
  );
}
