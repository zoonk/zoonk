import { CourseClosing } from "@/components/catalog-site/course-bar";
import { SafariBannerTag } from "@/components/marketing/app-download/app-banner";
import { Cast } from "@/components/marketing/poster-art";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { PageStartPassed } from "@/components/public/page-start";
import { PublicPage } from "@/components/public/public-page";
import { SiteClosing } from "@/components/public/site-closing";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import {
  type CertificateFacts,
  normalizeCertificateCode,
} from "@zoonk/core/certificates/certificate-contract";
import { getPublicCertificate } from "@zoonk/core/certificates/get-public-certificate";
import { listCurrentUserCertificates } from "@zoonk/core/certificates/list-certificates";
import { getPublicLibraryCourse } from "@zoonk/core/library/courses/get-library-course";
import { SubscribeMainAction } from "@zoonk/learn/_components/subscribe-gate";
import { CertificateGate, CertificateVerified } from "@zoonk/learn/certificates/certificate-page";
import { CertificateClaimArrival } from "@zoonk/learner-web/components/learn/certificate-claim-arrival";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Scene } from "@zoonk/ui/components/poster";
import { Field } from "@zoonk/ui/components/poster-field";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import {
  getCertificateLinks,
  getCertificateName,
  getCertificatePath,
} from "@zoonk/utils/certificate-links";
import { getBaseUrl } from "@zoonk/utils/origin";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense, cache } from "react";
/* oxlint-disable no-magic-numbers -- Where a poster's pieces lie, in the design's pixels. */
import { CertificateNotFound } from "./certificate-not-found";
import { CERTIFICATE_TOP_CLASS } from "./certificate-top";
import { CertificateView } from "./certificate-view";
import "@/components/public/public-site.css";
import "@/components/public/public-catalog.css";
import "./certificate-print.css";

type Props = PageProps<"/[lang]/c/[code]">;

/**
 * One read per request, shared by the metadata and the page. A locked certificate is only its
 * owner's: anyone else gets the page an unknown code gets.
 */
const readCertificate = cache(async (code: string) => {
  const normalized = normalizeCertificateCode(code);

  if (!normalized) {
    return null;
  }

  const [facts, owned] = await Promise.all([
    getPublicCertificate(normalized),
    listCurrentUserCertificates(),
  ]);

  const own =
    owned.status === "ready"
      ? owned.certificates.find((certificate) => certificate.code === normalized)
      : undefined;

  if (own?.locked) {
    return { facts: own, locked: true, owner: true };
  }

  return facts && { facts, locked: false, owner: Boolean(own) };
});

/** The page's own origin, so a preview's links and pictures point at the preview. */
function getLinks(facts: CertificateFacts) {
  return getCertificateLinks({ ...facts, origin: getBaseUrl() });
}

function getMetadataTitle(facts: CertificateFacts): string {
  const certificate = getCertificateName(facts);
  return facts.recipientName ? `${facts.recipientName} · ${certificate}` : certificate;
}

/** No index and no follow: a certificate is shared by its link, never found by search. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();
  const { code } = await params;
  const read = await readCertificate(code);
  const robots = { follow: false, index: false };

  if (!read) {
    return { robots, title: t("We couldn’t find this certificate") };
  }

  const { facts } = read;

  if (read.locked) {
    return { robots, title: getMetadataTitle(facts) };
  }

  const { imageUrls } = getLinks(facts);
  const title = getMetadataTitle(facts);
  const description = t("A certificate issued by Zoonk. Anyone with its link can check it.");
  const images = [{ alt: title, height: 630, url: imageUrls.link, width: 1200 }];

  return {
    description,
    openGraph: { description, images, title, type: "website" },
    robots,
    title,
    twitter: { card: "summary_large_image", description, images, title },
  };
}

type CertificateRead = Awaited<ReturnType<typeof readCertificate>>;

function CertificateBody({ read }: { read: CertificateRead }) {
  if (!read) {
    return <CertificateNotFound />;
  }

  const { facts } = read;

  if (read.locked) {
    return (
      <Field className="flex flex-1 flex-col" first tone="sky">
        <CertificateClaimArrival destination={getCertificatePath(facts.code)} />
        <div className={CERTIFICATE_TOP_CLASS}>
          <CertificateGate facts={facts} href="/certificates" />
        </div>
        <BottomBar className={cn(PUBLIC_CONTAINER_CLASS, "lg:max-w-[1280px]")}>
          <SubscribeMainAction />
        </BottomBar>
      </Field>
    );
  }

  return (
    <>
      {read.owner && <CertificateClaimArrival destination={getCertificatePath(facts.code)} />}
      <CertificateView
        facts={facts}
        figures={<CertificateFigures />}
        links={getLinks(facts)}
        owner={read.owner}
      />
    </>
  );
}

/** Zu, proud, and the Trickster it took beating, on either side of the sheet. */
function CertificateFigures() {
  return (
    <Scene className="st-certificate-cast" height={640} phone={330} width={1440}>
      <Cast at={[1010, 260, 340, 8]} layer={4} name="zu-proud" phone={[262, 226, 125, 8]} />
      <Cast at={[60, 330, 320, -6]} layer={4} name="trickster-defeated" phone={null} />
    </Scene>
  );
}

/** As tall as the screen, so the footer under it doesn't jump when the certificate arrives. */
function CertificateSkeleton() {
  return (
    <Field aria-busy="true" className="min-h-dvh" first tone="sky">
      <div className="st-wrap st-center st-certificate-top flex flex-col items-center">
        <CertificateVerified className="mb-5" />
        <Skeleton className="h-20 w-full max-w-3xl" />
        <Skeleton className="mt-3 h-20 w-2/3 max-w-2xl" />
        <Skeleton className="mt-6 h-6 w-80 max-w-full" />
      </div>
      <div className="st-certificate">
        <div className="st-certificate-sheet">
          <Skeleton className="aspect-297/210 w-full rounded-xl" />
        </div>
      </div>
    </Field>
  );
}

/**
 * Anyone but the owner, often a stranger who opened a shared link, ends on the site's ink band:
 * the certified course's own box while it's public, otherwise the goal box.
 */
async function CertificateClosing({ facts }: { facts?: CertificateFacts }) {
  const [t, course, goals] = await Promise.all([
    getExtracted("marketing"),
    facts?.courseId ? getPublicLibraryCourse({ courseId: facts.courseId }) : null,
    getExampleGoals(),
  ]);

  if (course) {
    return (
      <CourseClosing floating course={course} mood="proud" question={t("Start at your level.")} />
    );
  }

  return (
    <SiteClosing
      example={
        facts?.kind === "languageLevel" ? goals["language-learning"] : goals["learn-anything"]
      }
      mood={facts ? "proud" : "think"}
    />
  );
}

/**
 * The body and its closing arrive together, so a short page (an unknown code) doesn't push its
 * footer down when the closing streams in after it.
 */
async function CertificateDocument({ params }: Props) {
  const { code } = await params;
  const read = await readCertificate(code);
  const sells = !read?.owner;

  return (
    <PublicPage
      className="flex flex-col"
      closing={sells && <CertificateClosing facts={read?.facts} />}
      ownStart={sells}
      tone="sky"
    >
      {sells && <PageStartPassed />}
      <LearnerProvider>
        <CertificateBody read={read} />
      </LearnerProvider>
    </PublicPage>
  );
}

/** Its client parts, the closing's included, share the app's catalogs, as the course pages do. */
export default function CertificatePage(props: Props) {
  return (
    <ClientMessagesProvider scope="learn">
      <SafariBannerTag />
      <Suspense
        fallback={
          <PublicPage className="flex flex-col" ownStart tone="sky">
            <CertificateSkeleton />
          </PublicPage>
        }
      >
        <CertificateDocument {...props} />
      </Suspense>
    </ClientMessagesProvider>
  );
}
