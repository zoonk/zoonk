import { MarkRead } from "@/components/courses/mark-read";
import { GiveSituation } from "@/components/practice/give-situation";
import { SituationEditor } from "@/components/practice/situation-editor";
import { TryButton } from "@/components/practice/try-button";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getSituationPage } from "@/lib/my-practice";
import { getTraining } from "@/lib/my-trainings";
import { getDraftPath } from "@/lib/training-paths";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/situation/[situation]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("The other person") };
}

/** Opened from a course that starts with it, it leads back there, and whoever may say yes has read it. */
async function readCourse({ params, searchParams }: Props) {
  const [{ company }, { course }] = await Promise.all([params, searchParams]);
  const trainingId = uuidSchema().safeParse(course).data;
  const seen = trainingId ? await getTraining({ company, trainingId }) : null;
  return seen?.status === "ready" ? seen.data : null;
}

async function Situation({ params, searchParams }: Props) {
  const [t, { company, situation: situationId }, mine, course] = await Promise.all([
    getExtracted(),
    params,
    getMyCompany(params),
    readCourse({ params, searchParams }),
  ]);

  const found = await getSituationPage({ company, situationId });

  if (found.status !== "ready") {
    notFound();
  }

  const { channels, costs, inUse, isTested, page, today } = found.data;
  const canCall = costs.callsOn && channels.includes("phone");

  // What people get, which isn't what's on the screen while a change waits for its test.
  const given = isTested ? page : inUse;
  const canGive = given && (mine?.leads || mine?.role === "runs" || mine?.role === "owns");

  return (
    <PlaceChildPage
      back={
        course
          ? { href: getDraftPath({ company, trainingId: course.id }), label: course.title }
          : {
              href: getCompanyPath(company, "/practice"),
              label: t({
                description:
                  "[noun] The page of calls and chats somebody practices before the real ones.",
                message: "Practice",
              }),
            }
      }
      bar={
        (canGive || canCall || costs.chatsOn) && (
          <BottomBar>
            <BottomBarActions>
              {(canCall || costs.chatsOn) && (
                <TryButton
                  byPhone={canCall}
                  company={company}
                  person={page.person.name}
                  situationId={situationId}
                />
              )}
              {canGive && (
                <GiveSituation
                  company={company}
                  situation={{ id: situationId, title: given.title }}
                  isMain
                  today={today}
                />
              )}
            </BottomBarActions>
          </BottomBar>
        )
      }
      title={page.title}
    >
      <SituationEditor company={company} situation={found.data} />
      {course && <MarkRead company={company} lessonId={situationId} trainingId={course.id} />}
    </PlaceChildPage>
  );
}

export default function SituationPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Situation {...props} />
    </Suspense>
  );
}
