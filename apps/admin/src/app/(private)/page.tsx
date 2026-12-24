import { AdminPage, AdminPageBody, AdminPageHeader } from "@/components/admin-page";
import { AdminSection, AdminSectionSkeleton } from "@/components/admin-section";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { type Metadata } from "next";
import { Suspense } from "react";
import { loadAttention, loadWeek } from "./home-data";
import { AttentionTiles, AttentionTilesSkeleton, WeekTiles, WeekTilesSkeleton } from "./home-parts";

export const metadata: Metadata = { title: "Zoonk Admin" };

async function HomeOverview() {
  const [{ alerts, queues }, week] = await Promise.all([
    loadAttention(),
    Promise.all([getRequestInstant(), getAdminTimeZone()]).then(([now, timeZone]) =>
      loadWeek({ now, timeZone }),
    ),
  ]);

  return (
    <>
      {alerts.length > 0 ? (
        <AdminSection title="Library and AI alerts">
          <AttentionTiles items={alerts} />
        </AdminSection>
      ) : null}
      <WeekTiles week={week} />
      {queues.length > 0 || alerts.length === 0 ? (
        <AdminSection title="Inbox">
          <AttentionTiles items={queues} />
        </AdminSection>
      ) : null}
    </>
  );
}

export default function Home() {
  return (
    <AdminPage>
      <AdminPageHeader title="Home" />
      <AdminPageBody className="gap-10">
        <Suspense
          fallback={
            <>
              <AdminSectionSkeleton>
                <AttentionTilesSkeleton />
              </AdminSectionSkeleton>
              <AdminSectionSkeleton description>
                <WeekTilesSkeleton />
              </AdminSectionSkeleton>
            </>
          }
        >
          <HomeOverview />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
