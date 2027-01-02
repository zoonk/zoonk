import { HeadLine, ThingHead } from "@/components/look/thing-head";
import { GivenTo } from "@/components/path/given-to";
import { GiveMonth } from "@/components/path/open-give-month";
import { PathEditor } from "@/components/path/path-editor";
import { PathMenu } from "@/components/path/path-menu";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getPath } from "@/lib/my-paths";
import { getSituations } from "@/lib/my-practice";
import { getTrainings } from "@/lib/my-trainings";
import { leadsPeople } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/path/[path]">;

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

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readPath({ params }: Pick<Props, "params">) {
  const { company, path: pathId } = await params;

  const [mine, seen, choices] = await Promise.all([
    getMyCompany(params),
    getPath({ company, pathId }),
    readChoices(company),
  ]);

  return { choices, mine, seen };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readPath({ params })]);
  return { title: seen.status === "ready" ? seen.data.title : t("Courses") };
}

async function SeenPath({ params }: Pick<Props, "params">) {
  const { choices, mine, seen } = await readPath({ params });

  if (!mine || seen.status !== "ready") {
    return missing();
  }

  const t = await getExtracted();
  const { address, color, leads, role } = mine;
  const { givenTo, id, title, today } = seen.data;
  const canGive = leadsPeople({ leads, role });

  return (
    <PlaceChildPage
      actions={
        <>
          {canGive && <GiveMonth company={address} path={{ id, title }} today={today} />}
          <PathMenu canGive={canGive} company={address} path={seen.data} />
        </>
      }
      back={{ href: getCompanyPath(address, "/courses"), label: t("Courses") }}
      header={
        <ThingHead ground={{ company: color }} picture={getSticker("id badge")} title={title}>
          <HeadLine>
            <GivenTo givenTo={givenTo} />
          </HeadLine>
        </ThingHead>
      }
    >
      <PathEditor choices={choices} company={address} path={seen.data} />
    </PlaceChildPage>
  );
}

export default function PathPage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <SeenPath params={params} />
    </Suspense>
  );
}
