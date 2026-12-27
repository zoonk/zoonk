import {
  AdminDetailBody,
  AdminDetailColumns,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSection, AdminSectionSkeleton } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { Link } from "@/components/link";
import { getContentFix, rowKeyOf } from "@/data/content-fixes/get-content-fix";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { languagePairName } from "@/lib/language-filter";
import { LINK_CLASS } from "@/lib/link-class";
import { getMainPageUrl } from "@zoonk/utils/url";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentFixChanges } from "../_components/content-fix-changes";
import { FixReviewBar, ReviewBarSkeleton } from "../_components/content-fix-decision";
import { ContentFixEffects } from "../_components/content-fix-effects";
import { ContentFixTechnicalDetails, proposalFacts } from "../_components/content-fix-facts";
import { ContentFixMedia, MediaWaitingNote } from "../_components/content-fix-media";
import { ContentFixOutcome } from "../_components/content-fix-outcome";
import {
  contentFixEffectsTitles,
  contentFixState,
  contentFixStatusLabels,
  contentFixStatusTones,
} from "../content-fix-status";
import { readContentFixViewer } from "../content-fix-viewer";

type Props = PageProps<"/content-fixes/[fixId]">;

type ContentFixDetail = NonNullable<Awaited<ReturnType<typeof getContentFix>>>;

const FIX_PARENTS = [{ href: "/content-fixes", label: "Content fixes" }];

async function readFix(params: Props["params"]): Promise<ContentFixDetail> {
  const { fixId } = await params;
  const fix = isUuid(fixId) ? await getContentFix(fixId) : null;

  if (!fix) {
    notFound();
  }

  return fix;
}

function getTitle(fix: ContentFixDetail): string {
  const subject = fix.location.trail.at(-1) ?? "deleted content";
  return fix.revertsId ? `Undo a fix to ${subject}` : `Fix to ${subject}`;
}

export const metadata: Metadata = { title: "Content fix" };

export default function ContentFixPage({ params }: Props) {
  return (
    <AdminDetailPage fallback={<ContentFixSkeleton />}>
      <ContentFixContent params={params} />
    </AdminDetailPage>
  );
}

/** The question a "replace" asks instead, or the one a "restore" retires. */
function correctedCopyId(change: ContentFixDetail["changes"][number]): string | null {
  if (change.op === "replace") {
    return change.replacementId;
  }

  return change.op === "restore" && "retires" in change ? change.retires : null;
}

/** Shared content such as a skill or a source has no Admin page: its place is plain text. */
function ContentPlace({ href, place }: { href: string | null; place: string }) {
  if (!place) {
    return "It was deleted after the fix was proposed.";
  }

  return href ? (
    <Link className={LINK_CLASS} href={href}>
      {place}
    </Link>
  ) : (
    place
  );
}

function Where({ fix }: { fix: ContentFixDetail }) {
  const { adminHref, language, mainUrl, trail } = fix.location;
  // The title names the changed row, so its place is the trail above it.
  const place = trail.slice(0, -1).join(" › ");
  const content = trail.length === 0 ? "" : place || (adminHref ? "Its page" : null);

  return (
    <>
      {content === null && !language && !mainUrl ? null : (
        <AdminSection title="Where">
          <DetailFields>
            {content === null ? null : (
              <DetailField label="Content">
                <ContentPlace href={adminHref} place={content} />
              </DetailField>
            )}
            <DetailField label="Language">
              {language ? languagePairName(fix.location) : null}
            </DetailField>
            {mainUrl ? (
              <DetailField label="In Zoonk">
                <a className={LINK_CLASS} href={mainUrl} rel="noreferrer" target="_blank">
                  See it as learners do
                </a>
              </DetailField>
            ) : null}
          </DetailFields>
        </AdminSection>
      )}

      <ContentFixTechnicalDetails>
        <DetailField label="Fix id">{fix.id}</DetailField>
        {fix.changes.map((change) => (
          <DetailField key={`${rowKeyOf(change)}:${change.op}`} label="Changed row id">
            {change.id}
          </DetailField>
        ))}
        {fix.changes.map(correctedCopyId).map(
          (id) =>
            id && (
              <DetailField key={id} label="Corrected copy id">
                {id}
              </DetailField>
            ),
        )}
        {fix.changes.map((change) =>
          change.model === "Lesson" && change.op === "setScreens" ? (
            <DetailField key={`${change.id}:version`} label="Screen version">
              {change.before.version} → {change.after.version}
            </DetailField>
          ) : null,
        )}
        {[...fix.names].map(([id, name]) => (
          <DetailField key={id} label={name}>
            {id}
          </DetailField>
        ))}
      </ContentFixTechnicalDetails>
    </>
  );
}

function Why({ fix, timeZone }: { fix: ContentFixDetail; timeZone: string }) {
  return (
    <AdminSection title="Why">
      <p className="max-w-2xl text-sm leading-6 wrap-break-word whitespace-pre-wrap">
        {fix.reason}
      </p>

      {fix.batchSize > 1 || fix.reverts || fix.feedback ? (
        <DetailFields>
          {fix.batchSize > 1 && (
            <DetailField label="Proposed with">
              <Link className={LINK_CLASS} href={`/content-fixes/batches/${fix.batchId}`}>
                {fix.batchSize - 1 === 1
                  ? "1 other fix"
                  : `${String(fix.batchSize - 1)} other fixes`}
              </Link>
            </DetailField>
          )}
          {fix.reverts && (
            <DetailField label="Undoes">
              <Link className={LINK_CLASS} href={`/content-fixes/${fix.reverts.id}`}>
                An earlier fix
              </Link>
            </DetailField>
          )}
          {fix.feedback && (
            <DetailField label="A learner wrote">
              <Link className={LINK_CLASS} href={`/feedback/messages/${fix.feedback.id}`}>
                Message from {formatDate(fix.feedback.createdAt, { timeZone })}
              </Link>
              <span className="text-muted-foreground mt-1 line-clamp-4 block whitespace-pre-wrap">
                {fix.feedback.message}
              </span>
            </DetailField>
          )}
        </DetailFields>
      ) : null}
    </AdminSection>
  );
}

async function ContentFixContent({ params }: Pick<Props, "params">) {
  const [fix, viewer, timeZone] = await Promise.all([
    readFix(params),
    readContentFixViewer(),
    getAdminTimeZone(),
  ]);

  const isProposed = fix.status === "proposed";
  const mediaOwed = isProposed && fix.mediaOwedAt !== null;
  const state = contentFixState(fix);

  return (
    <>
      <AdminDetailHeader
        alert={{
          children: contentFixStatusLabels[state],
          state,
          tone: contentFixStatusTones[state],
        }}
        facts={proposalFacts({ fix, timeZone })}
        parents={FIX_PARENTS}
        title={getTitle(fix)}
      />

      <AdminDetailBody
        bar={
          isProposed || (fix.status === "approved" && fix.deciderId === viewer.id) ? (
            <FixReviewBar
              approveLabel="Approve with passkey"
              batchId={fix.batchId}
              finishing={isProposed ? 0 : 1}
              fixIds={isProposed ? [fix.id] : []}
              hasPasskey={viewer.hasPasskey}
              reject={isProposed ? { fixId: fix.id } : undefined}
              settingsUrl={getMainPageUrl({ locale: "en", path: "/profile" })}
              waiting={
                mediaOwed ? <MediaWaitingNote fixId={fix.id} media={fix.media} /> : undefined
              }
            />
          ) : null
        }
      >
        <AdminDetailColumns aside={<Where fix={fix} />}>
          <ContentFixOutcome fix={fix} viewer={viewer} />
          <Why fix={fix} timeZone={timeZone} />

          <AdminSection title="Changes">
            <ContentFixChanges fix={fix} />
            {fix.status === "proposed" && <ContentFixMedia fix={fix} retry={false} />}
          </AdminSection>

          <AdminSection title={contentFixEffectsTitles[contentFixState(fix)]}>
            <ContentFixEffects fix={fix} />
          </AdminSection>
        </AdminDetailColumns>

        {/* The bar's note is drawn over the page's end, so the end leaves it a line. */}
        {mediaOwed ? <div aria-hidden="true" className="h-10" /> : null}
      </AdminDetailBody>
    </>
  );
}

function ContentFixSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton parents={FIX_PARENTS} />

      <AdminDetailBody bar={<ReviewBarSkeleton />}>
        <AdminSectionSkeleton />
        <AdminSectionSkeleton rows={2} />
        <AdminSectionSkeleton description rows={6} />
      </AdminDetailBody>
    </>
  );
}
