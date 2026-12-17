import { CourseClosing } from "@/components/catalog-site/course-bar";
import { CertificateClaimArrival } from "@/components/learn/certificate-claim-arrival";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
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
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { PageTop } from "@zoonk/ui/components/page-top";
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
      <section className="bg-ground flex flex-1 flex-col">
        <CertificateClaimArrival destination={getCertificatePath(facts.code)} />
        <div className={CERTIFICATE_TOP_CLASS}>
          <CertificateGate facts={facts} href="/certificates" />
        </div>
        <BottomBar className={cn(PUBLIC_CONTAINER_CLASS, "lg:max-w-[1280px]")}>
          <SubscribeMainAction />
        </BottomBar>
      </section>
    );
  }

  return (
    <>
      {read.owner && <CertificateClaimArrival destination={getCertificatePath(facts.code)} />}
      <CertificateView facts={facts} links={getLinks(facts)} owner={read.owner} />
    </>
  );
}

/** As tall as the screen, so the footer under it doesn't jump when the certificate arrives. */
function CertificateSkeleton() {
  return (
    <div aria-busy="true" className="bg-ground min-h-dvh">
      <div className={CERTIFICATE_TOP_CLASS}>
        <PageTop>
          <CertificateVerified className="mb-2" />
          <Skeleton className="h-10 w-full max-w-2xl" />
          <Skeleton className="mt-1 h-10 w-2/3 max-w-xl" />
          <Skeleton className="mt-2.5 h-5 w-80 max-w-full" />
        </PageTop>
        <div className="mt-8 grid items-start gap-7 min-[72rem]:grid-cols-[minmax(0,1fr)_320px] min-[72rem]:gap-12">
          <Skeleton className="aspect-297/210 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      </div>
    </div>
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
      closing={
        sells && (
          <ClientMessagesProvider scope="goal">
            <CertificateClosing facts={read?.facts} />
          </ClientMessagesProvider>
        )
      }
      ownStart={sells}
    >
      {sells && <PageStartPassed />}
      <ClientMessagesProvider scope="learn">
        <MainLearnProvider>
          <CertificateBody read={read} />
        </MainLearnProvider>
      </ClientMessagesProvider>
    </PublicPage>
  );
}

export default function CertificatePage(props: Props) {
  return (
    <Suspense
      fallback={
        <PublicPage className="flex flex-col" ownStart>
          <ClientMessagesProvider scope="learn">
            <CertificateSkeleton />
          </ClientMessagesProvider>
        </PublicPage>
      }
    >
      <CertificateDocument {...props} />
    </Suspense>
  );
}
