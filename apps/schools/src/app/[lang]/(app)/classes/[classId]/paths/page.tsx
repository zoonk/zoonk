import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { PathsScreen } from "@/components/paths/paths-screen";
import { getClassStudentsPath } from "@/lib/class-paths";
import { getPathsPath } from "@/lib/learning-paths";
import { getPersonPartPath } from "@/lib/person-paths";
import { readGiveTo, readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getPathsToGive } from "@zoonk/core/schools/paths/get-paths-to-give";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/paths">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[heading] The learning paths of a class's students: a few activities each.",
      message: "Paths",
    }),
  };
}

async function Paths({ params, searchParams }: Props) {
  const [t, { classId: inClass }, query] = await Promise.all([
    getExtracted(),
    params,
    searchParams,
  ]);

  const { personIds } = readGiveTo(query);

  const asked = {
    classId: readId(inClass) ?? notFound(),
    classSubjectId: readId(query.subject),
    personIds: personIds.length > 0 ? personIds : undefined,
    skillId: readId(query.skill),
  };

  const answer = await getPathsToGive(asked);

  if (answer.status === "signedOut") {
    return <SignInGate next={getPathsPath(asked)} />;
  }

  const paths = readyOrMissing(answer) ?? notFound();
  const [only, ...others] = personIds;
  const name = paths.rows[0]?.students.find(({ personId }) => personId === only)?.name.full;

  // One student's comes from their own page, and everybody's from the class's.
  const back =
    only && others.length === 0 && name
      ? { href: getPersonPartPath({ part: "work", personId: only }), label: name }
      : { href: getClassStudentsPath(asked.classId), label: t("Students") };

  return (
    <PlaceChildPage
      back={back}
      measure="column"
      title={t({
        description: "[heading] The learning paths of a class's students: a few activities each.",
        message: "Paths",
      })}
    >
      <PathsScreen
        asked={asked}
        back={back.href}
        // What's proposed changed, such as a lesson that's written now, so what they see does too.
        key={JSON.stringify(paths.rows)}
        paths={paths}
      />
    </PlaceChildPage>
  );
}

export default function PathsPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Paths {...props} />
    </Suspense>
  );
}
