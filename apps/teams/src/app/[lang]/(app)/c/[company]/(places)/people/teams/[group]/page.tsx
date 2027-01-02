import { getPeopleBack } from "@/components/app/people-back";
import { GiveCourse } from "@/components/people/give-course";
import { GroupMenu } from "@/components/people/group-menu";
import { TeamFaces } from "@/components/people/team-faces";
import { TeamGets } from "@/components/people/team-gets";
import { getGroup } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/teams/[group]">;

async function readGroup({ params, searchParams }: Props) {
  const [{ company, group: groupId }, { shown }, mine] = await Promise.all([
    params,
    searchParams,
    getMyCompany(params),
  ]);

  const faces = Number(shown);

  return {
    mine,
    seen: await getGroup({ company, groupId, shown: Number.isInteger(faces) ? faces : undefined }),
  };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readGroup(props)]);

  return {
    title: seen.status === "ready" ? seen.data.name : t({ id: "coworkers", message: "People" }),
  };
}

async function SeenGroup(props: Props) {
  const { mine, seen } = await readGroup(props);

  if (!mine || seen.status !== "ready") {
    return missing();
  }

  const { address, color, role } = mine;
  const runs = runsCompany(mine);
  const { id, name, today } = seen.data;

  return (
    <PlaceChildPage
      actions={
        <>
          <GiveCourse company={address} from={{ group: { id, name } }} today={today} />
          <GroupMenu company={address} group={{ id, name }} runs={runs} />
        </>
      }
      back={await getPeopleBack(mine)}
      title={name}
    >
      <TeamFaces company={address} group={seen.data} runs={runs} />
      <TeamGets
        color={color}
        company={address}
        group={seen.data}
        runs={runs}
        writes={role !== "learns"}
      />
    </PlaceChildPage>
  );
}

export default function GroupPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <SeenGroup {...props} />
    </Suspense>
  );
}
