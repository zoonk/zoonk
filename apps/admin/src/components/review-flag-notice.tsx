import { AdminNotice } from "@/components/admin-notice";
import { Link } from "@/components/link";
import { countOpenReviewFlags } from "@/data/review-flags/list-review-flags";
import { formatCount } from "@/lib/format";

export async function ReviewFlagNotice({
  target,
}: {
  target: { itemId: string } | { lessonId: string };
}) {
  const open = await countOpenReviewFlags(target);

  if (open === 0) {
    return null;
  }

  return (
    <AdminNotice
      title={`A source this was built on changed after it was written (${formatCount(open, "open flag")})`}
    >
      <Link href="/review-flags">Needs review</Link>
    </AdminNotice>
  );
}
