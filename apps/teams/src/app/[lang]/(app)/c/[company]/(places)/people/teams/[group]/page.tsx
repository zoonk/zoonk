import { getPeopleBack } from "@/components/app/people-back";
import { Give } from "@/components/give/give";
import { GroupMenu } from "@/components/people/group-menu";
import { Group } from "@/components/results/group";
import { getGroup } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/teams/[group]">;

async function readGroup({ params }: Pick<Props, "params">) {
  const [{ company, group: groupId }, mine] = await Promise.all([params, getMyCompany(params)]);
  return { mine, seen: await getGroup({ company, groupId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readGroup({ params })]);

  return {
    title: seen.status === "ready" ? seen.data.name : t({ id: "coworkers", message: "People" }),
  };
}

async function SeenGroup({ params }: Pick<Props, "params">) {
  const { mine, seen } = await readGroup({ params });

  if (!mine || seen.status !== "ready") {
    return missing();
  }

  const { address, role } = mine;
  const { id, name, today } = seen.data;

  return (
    <PlaceChildPage
      actions={
        <>
          <Give company={address} from={{ group: { id, name } }} size="bar" today={today} />
          {runsCompany(mine) && <GroupMenu company={address} group={{ id, name }} />}
        </>
      }
      back={await getPeopleBack(mine)}
      title={name}
    >
      <Group company={address} runs={runsCompany(mine)} writes={role !== "learns"} {...seen.data} />
    </PlaceChildPage>
  );
}

export default function GroupPage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <SeenGroup params={params} />
    </Suspense>
  );
}
