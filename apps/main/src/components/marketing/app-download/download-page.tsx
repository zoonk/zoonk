import { describePlan } from "@/components/marketing/describe-plan";
import { MarketingQuestions } from "@/components/marketing/marketing-questions";
import {
  type MarketingQuestion,
  getFreeQuestion,
} from "@/components/marketing/pages/shared-questions";
import { Cast, Piece } from "@/components/marketing/poster-art";
import { PublicPage } from "@/components/public/public-page";
import { SiteClosing } from "@/components/public/site-closing";
import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { JsonLd, faqJsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { AppQrCode } from "./app-qr-code";
import { StoreBadges } from "./store-badges";
import "@/components/public/public-site.css";

export async function getDownloadMetadata(): Promise<Metadata> {
  const [t, language] = await Promise.all([getExtracted("marketing"), lang()]);

  return {
    alternates: getLocalizedAlternates({ href: "/download", language }),
    description: t({
      description: "The download page's description for search results.",
      message:
        "Get the Zoonk app on the App Store or Google Play. Your study plan, short lessons and personal tutor, on your phone or tablet.",
    }),
    openGraph: getPageShareCardImage({
      alt: t("Get the app"),
      href: "/download",
      locale: language,
    }),
    title: {
      absolute: t({
        description: "The download page's title in search results and the browser tab.",
        message: "Download the Zoonk app for iPhone, iPad and Android",
      }),
    },
  };
}

async function DownloadHero() {
  const t = await getExtracted("marketing");

  return (
    <SplitHero
      clip
      lead={t({
        description:
          "Under the download page's headline: what the Zoonk app does, for someone who has never heard of it.",
        message: "Type a goal, get a study plan and learn with short lessons.",
      })}
      scene={
        <Scene height={820} phone={470}>
          <Piece
            alt={t("A lesson on sound waves in the iPhone app, with two waves that cancel out.")}
            at={[325, 130, 320, 7]}
            device="iphone"
            eager
            name="lessonWaves"
            phone={[186, 70, 210, 7]}
          />
          <Piece
            alt={t(
              "A lesson on the layers of Earth: match each number on the picture to its name.",
            )}
            at={[45, 40, 310, -6]}
            device="android"
            eager
            layer={3}
            name="earth"
            phone={[14, 28, 206, -6]}
          />
        </Scene>
      }
      title={t.rich({
        description:
          "The download page's headline, over the App Store and Google Play buttons: Zoonk has an app for the visitor's phone. <em> marks the part on its own line.",
        message: "Zoonk on <em>your phone.</em>",
        values: { em },
      })}
      tone="sky"
    >
      <div className="st-get">
        <AppQrCode className="st-get-code" />
        <StoreBadges />
      </div>
    </SplitHero>
  );
}

async function EveryScreenIdea() {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the download page: the same study plan is on the phone, the tablet and the computer. <em> marks the part on its own line.",
        message: "One plan, <em>every screen.</em>",
        values: { em },
      })}
      lead={t("Log in and your plan is there, on your phone, your tablet and your computer.")}
      scene={
        <Scene height={800} phone={500}>
          <Piece
            alt={await describePlan(goals["language-learning"])}
            at={[-10, 170, 440, -3]}
            name="planLanguage"
            phone={[14, 40, 280, -3]}
          />
          <Piece
            alt={t("A practice call in progress: both sides of the conversation so far.")}
            at={[316, 90, 270, 5]}
            device="iphone"
            layer={3}
            name="call"
            phone={[210, 96, 164, 5]}
          />
          <Cast at={[425, 590, 190, 6]} layer={4} name="zu-happy" phone={[262, 392, 112, 6]} />
        </Scene>
      }
      tone="peach"
    >
      <div className="st-get">
        <StoreBadges />
      </div>
    </IdeaField>
  );
}

async function getQuestions(): Promise<MarketingQuestion[]> {
  const [t, freeQuestion] = await Promise.all([getExtracted("marketing"), getFreeQuestion()]);

  return [
    {
      answer: t(
        "No. Zoonk works in your browser too, on a phone or a computer. The app can also send your study reminders as notifications.",
      ),
      id: "browser",
      question: t("Do I need the app?"),
    },
    {
      answer: t(
        "iPhones and iPads with iOS 26 or iPadOS 26 or newer, and phones and tablets with Android 8 or newer.",
      ),
      id: "devices",
      question: t("Which phones and tablets does it work on?"),
    },
    freeQuestion,
  ];
}

export async function DownloadPage() {
  const [goals, questions] = await Promise.all([getExampleGoals(), getQuestions()]);

  return (
    <PublicPage
      appBanner={false}
      closing={<SiteClosing example={goals["language-learning"]} mood="cheer" />}
      ownStart
      pathname="/download"
      tone="sky"
    >
      <JsonLd items={[faqJsonLd(questions)]} />
      <DownloadHero />
      <EveryScreenIdea />
      <MarketingQuestions questions={questions} />
    </PublicPage>
  );
}
