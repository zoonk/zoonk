import {
  AdminDetailBody,
  AdminDetailColumns,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSectionSkeleton } from "@/components/admin-section";
import { AdminRecordTabs, readAdminTab } from "@/components/admin-tabs";
import { WrittenBySection } from "@/components/provenance";
import { ReviewFlagNotice } from "@/components/review-flag-notice";
import { getItem } from "@/data/items/get-item";
import { ITEM_FORMAT_LABELS, getItemLabel } from "@/lib/item-label";
import { languageName } from "@/lib/language-filter";
import { readRecord } from "@/lib/read-record";
import { type Metadata } from "next";
import { Suspense } from "react";
import { ItemAnswers } from "./item-answers";
import { ItemExplanations } from "./item-explanations";
import { ItemGrades } from "./item-grades";
import { ItemAbout, ItemDetails, ItemQuestion } from "./item-overview";

export const metadata: Metadata = { title: "Practice question" };

const ITEM_PARENTS = [{ href: "/items", label: "Practice questions" }];

const ITEM_TABS = [
  { label: "Question", value: "question" },
  { label: "Details", value: "details" },
  { label: "Written by", value: "written" },
] as const;

export default function ItemDetailPage({ params, searchParams }: PageProps<"/items/[id]">) {
  return (
    <AdminDetailPage fallback={<ItemDetailSkeleton />}>
      <ItemDetailContent params={params} searchParams={searchParams} />
    </AdminDetailPage>
  );
}

async function ItemDetailContent({ params, searchParams }: PageProps<"/items/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);

  const item = await readRecord({ id, load: getItem });

  const tab = readAdminTab({ tabs: ITEM_TABS, value: query.tab });

  return (
    <>
      <AdminDetailHeader
        facts={[ITEM_FORMAT_LABELS[item.format], languageName(item.language)]}
        parents={ITEM_PARENTS}
        title={getItemLabel(item)}
      />

      <AdminDetailBody>
        <Suspense fallback={null}>
          <ReviewFlagNotice target={{ itemId: item.id }} />
        </Suspense>

        <AdminRecordTabs
          current={tab}
          label="Practice question"
          path={`/items/${item.id}`}
          tabs={ITEM_TABS}
        />

        {tab === "question" ? (
          <AdminDetailColumns
            aside={
              <>
                <Suspense fallback={<AdminSectionSkeleton rows={2} />}>
                  <ItemAnswers itemId={item.id} />
                </Suspense>
                <ItemAbout item={item} />
              </>
            }
          >
            <ItemQuestion item={item} />
          </AdminDetailColumns>
        ) : null}

        {tab === "details" ? (
          <>
            <ItemDetails item={item} />
            <ItemExplanations item={item} />
            {item.format === "typed" && (
              <Suspense fallback={<AdminSectionSkeleton rows={2} />}>
                <ItemGrades itemId={item.id} />
              </Suspense>
            )}
          </>
        ) : null}

        {tab === "written" ? <WrittenBySection provenance={item} title="Written by" /> : null}
      </AdminDetailBody>
    </>
  );
}

function ItemDetailSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton parents={ITEM_PARENTS} />

      <AdminDetailBody>
        <AdminSectionSkeleton rows={8} />
        <AdminSectionSkeleton />
      </AdminDetailBody>
    </>
  );
}
