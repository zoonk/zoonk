import { AdminPage, AdminPageBody, AdminPageHeader } from "@/components/admin-page";
import { AdminSection, AdminSectionSkeleton } from "@/components/admin-section";
import { type Metadata } from "next";
import { Suspense } from "react";
import { loadAttention, loadWeek } from "./home-data";
import { AttentionTiles, AttentionTilesSkeleton, WeekTiles, WeekTilesSkeleton } from "./home-parts";

export const metadata: Metadata = { title: "Zoonk Admin" };

async function HomeAttention() {
  const { alerts, queues } = await loadAttention();

  return (
    <>
      {queues.length > 0 || alerts.length === 0 ? (
        <AdminSection title="Inbox">
          <AttentionTiles items={queues} />
        </AdminSection>
      ) : null}
      {alerts.length > 0 ? (
        <AdminSection title="Library and AI alerts">
          <AttentionTiles items={alerts} />
        </AdminSection>
      ) : null}
    </>
  );
}

async function HomeWeek() {
  "use cache: private";

  return <WeekTiles week={await loadWeek(new Date())} />;
}

function Week() {
  return (
    <AdminSection
      description="The lighter line on the left shows the previous 7 days."
      title="Last 7 complete days"
    >
      <Suspense fallback={<WeekTilesSkeleton />}>
        <HomeWeek />
      </Suspense>
    </AdminSection>
  );
}

export default function Home() {
  return (
    <AdminPage>
      <AdminPageHeader title="Home" />

      <AdminPageBody className="gap-10">
        {/* What follows the tiles arrives with them: how many there are isn't known before, so
            anything drawn under their skeleton would jump when they load. */}
        <Suspense
          fallback={
            <AdminSectionSkeleton>
              <AttentionTilesSkeleton />
            </AdminSectionSkeleton>
          }
        >
          <HomeAttention />
          <Week />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
