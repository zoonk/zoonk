import { SignInGate } from "@/components/app/sign-in-gate";
import { AiChoice } from "@/components/family/ai-choice";
import { FamilyDetails } from "@/components/family/family-details";
import { SchoolLine } from "@/components/family/school-line";
import { getChildBack } from "@/lib/child-back";
import { getChildPath } from "@/lib/family-paths";
import { mustBeId } from "@/lib/must-be-id";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getAiChoice, getChildren, getFamily } from "@zoonk/core/schools/families/get-family";
import { FAMILY_LANGUAGES } from "@zoonk/core/schools/messages/family-words/family-words";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/children/[personId]/family">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description:
        "A family's page with who may pick their child up, what the school knows, and how it reaches them.",
      message: "Your details",
    }),
  };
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

  mustBeId(personId);

  const [answer, children, choice, mine, back] = await Promise.all([
    getFamily({ personId }),
    getChildren(),
    getAiChoice({ personId }),
    getMySchools(),
    getChildBack(personId),
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getChildPath(personId)} />;
  }

  const family = readyOrMissing(answer);

  const child =
    children.status === "ready" ? children.data.find(({ id }) => id === personId) : null;

  return (
    <PlaceChildPage
      back={back}
      className="gap-10"
      measure="column"
      subtitle={<SchoolLine school={mine?.schools.find(({ id }) => id === child?.schoolId)} />}
      title={t({
        description:
          "A family's page with who may pick their child up, what the school knows, and how it reaches them.",
        message: "Your details",
      })}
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
          title={t({
            description:
              "A family's page with who may pick their child up, what the school knows, and how it reaches them.",
            message: "Your details",
          })}
        >
          <Skeleton aria-hidden="true" className="h-60 rounded-2xl" />
        </PlaceChildPage>
      }
    >
      <Details params={params} />
    </Suspense>
  );
}
