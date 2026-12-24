import { AddRow } from "@/components/path/add-row";
import { GivenTo } from "@/components/path/given-to";
import { GiveMonth } from "@/components/path/open-give-month";
import { PathEditor } from "@/components/path/path-editor";
import { PathMenu } from "@/components/path/path-menu";
import { getCompanyPath } from "@/lib/company-paths";
import { PATHS_PATH } from "@/lib/month-paths";
import { getMyCompany } from "@/lib/my-company";
import { getPath } from "@/lib/my-paths";
import { getSituations } from "@/lib/my-practice";
import { getTrainings } from "@/lib/my-trainings";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/path/[path]">;

async function readPath({ params }: Pick<Props, "params">) {
  const [{ company, path: pathId }, mine] = await Promise.all([params, getMyCompany(params)]);
  return { mine, seen: await getPath({ company, pathId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readPath({ params })]);
  return { title: seen.status === "ready" ? seen.data.title : t("Courses") };
}

async function getBack(company: string) {
  const t = await getExtracted();

  return {
    href: getCompanyPath(company, PATHS_PATH),
    label: t({
      description: "The page of what each new person at a company gets in their first month.",
      message: "New hires",
    }),
  };
}

/** What a row can be: the courses people may take, and the practices that aren't drafts. */
async function readChoices(company: string) {
  const [trainings, situations] = await Promise.all([
    getTrainings(company),
    getSituations(company),
  ]);

  return {
    situations: (situations.status === "ready" ? situations.data.yours : [])
      .filter(({ isDraft }) => !isDraft)
      .map(({ id, title }) => ({ id, title })),
    trainings: (trainings.status === "ready" ? trainings.data : [])
      .filter(({ open, state }) => state === "ready" && open === 0)
      .map(({ id, title }) => ({ id, title })),
  };
}

async function SeenPath({ params }: Pick<Props, "params">) {
  const { mine, seen } = await readPath({ params });

  if (!mine || seen.status !== "ready") {
    notFound();
  }

  const { address, leads, role } = mine;
  const { givenTo, id, people, title, today } = seen.data;
  const choices = await readChoices(address);
  const canGive = leads || role === "runs" || role === "owns";
  const isGivenToNewPeople = givenTo.everyone || givenTo.groups.length > 0;

  return (
    <PlaceChildPage
      actions={
        <>
          <AddRow choices={choices} company={address} pathId={id} people={people} />
          <PathMenu canGive={canGive} company={address} path={seen.data} />
        </>
      }
      back={await getBack(address)}
      bar={
        canGive &&
        !isGivenToNewPeople && (
          <BottomBar>
            <BottomBarActions>
              <GiveMonth company={address} path={{ id, title }} today={today} />
            </BottomBarActions>
          </BottomBar>
        )
      }
      className="gap-9"
      subtitle={<GivenTo givenTo={givenTo} />}
      title={title}
    >
      <PathEditor choices={choices} company={address} path={seen.data} />
    </PlaceChildPage>
  );
}

async function PathOnItsWay({ params }: Pick<Props, "params">) {
  const { company } = await params;

  return (
    <PlaceChildPage back={await getBack(company)} title={<PendingTitle />}>
      <RowsSkeleton />
    </PlaceChildPage>
  );
}

export default function PathPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <PathOnItsWay params={params} />
        </Suspense>
      }
    >
      <SeenPath params={params} />
    </Suspense>
  );
}
