import { NARROW_EM, ShareCardField, TitleHalf } from "@/lib/metadata/catalog-opengraph-image";
import { OpenGraphLogo } from "@/lib/metadata/open-graph-logo";
import { getOpenGraphTitleWeight } from "@/lib/metadata/open-graph-title-weight";
import { PAPER_COLORS } from "@/lib/metadata/paper-palette";
import { ShadowedBox, drawShadow } from "@/lib/metadata/shadowed-box";
import { ShareCardFigure } from "@/lib/metadata/share-card-art";
import { shareCardFonts } from "@/lib/metadata/share-card-fonts";
import { OWN_PICTURES_RENDERER, SHARE_CARD_SIZE } from "@/lib/metadata/share-card-image";
import { keepEm, splitMarkedTitle } from "@/lib/metadata/share-card-title";
import { SHARE_CARD_TONES } from "@/lib/metadata/share-card-tones";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { countEms } from "@zoonk/learner-web/lib/open-graph/text-size";
import { DEFAULT_LOCALE, isValidLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { ImageResponse } from "next/og";

/** Vercel bundles routes by their limits, so one of its own keeps sharp and fonts out of the API's function. */
export const maxDuration = 10;

const TONE = "blue";

const LARGEST_GOAL_SIZE = 36;
const ACTION_SCALE = 0.83;

const GOAL_RADIUS = 32;

const GOAL_SHADOW = await drawShadow({
  blur: 60,
  color: "rgba(0, 16, 61, 0.26)",
  height: 124,
  offset: 24,
  radius: GOAL_RADIUS,
  width: 1000,
});

/** What the goal box leaves its words, between its paddings, its gaps and its button's own. */
const GOAL_WORDS_WIDTH = 836;

/** One size for the box's words, so a long goal is never cut: German's run a third longer. */
function getGoalSize({ action, example, lead }: { action: string; example: string; lead: string }) {
  const ems =
    countEms({ narrow: NARROW_EM, text: `${lead}${example}` }) +
    countEms({ narrow: NARROW_EM, text: action }) * ACTION_SCALE;

  return Math.min(LARGEST_GOAL_SIZE, Math.floor(GOAL_WORDS_WIDTH / ems));
}

export function generateStaticParams() {
  return routing.locales.map((language) => ({ lang: language }));
}

function GoalField({ action, example, lead }: { action: string; example: string; lead: string }) {
  const size = getGoalSize({ action, example, lead });

  return (
    <ShadowedBox shadow={GOAL_SHADOW} style={{ bottom: 72, left: 100 }}>
      <div
        style={{
          alignItems: "center",
          background: PAPER_COLORS.paper,
          borderRadius: GOAL_RADIUS,
          color: SHARE_CARD_TONES.sky.ink,
          display: "flex",
          gap: 14,
          height: "100%",
          padding: "0 22px 0 42px",
          width: "100%",
        }}
      >
        <span
          style={{
            flexShrink: 0,
            fontSize: size,
            fontWeight: getOpenGraphTitleWeight(lead),
            letterSpacing: "-0.03em",
            whiteSpace: "nowrap",
          }}
        >
          {lead}
        </span>

        <span
          style={{
            alignItems: "center",
            color: SHARE_CARD_TONES.sky.muted,
            display: "flex",
            flexGrow: 1,
            fontSize: size,
            letterSpacing: "-0.03em",
            minWidth: 0,
            overflow: "hidden",
            whiteSpace: "nowrap",
          }}
        >
          {example}
        </span>

        <span
          style={{
            alignItems: "center",
            background: PAPER_COLORS.ink,
            borderRadius: 18,
            color: PAPER_COLORS.paper,
            display: "flex",
            flexShrink: 0,
            fontSize: Math.round(size * ACTION_SCALE),
            fontWeight: 500,
            height: 82,
            letterSpacing: "-0.015em",
            padding: "0 30px",
            whiteSpace: "nowrap",
          }}
        >
          {action}
        </span>
      </div>
    </ShadowedBox>
  );
}

export async function GET(_request: Request, { params }: RouteContext<"/[lang]/share-card">) {
  const { lang } = await params;
  const locale = isValidLocale(lang) ? lang : DEFAULT_LOCALE;

  const [t, marketing] = await Promise.all([
    getExtracted({ locale }),
    getExtracted({ locale, namespace: "marketing" }),
  ]);

  const question = splitMarkedTitle(
    marketing.markup({
      description:
        "A public page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
      message: "What’s <em>your goal?</em>",
      values: { em: keepEm },
    }),
  );

  return new ImageResponse(
    <ShareCardField language={locale} tone={TONE}>
      <div style={{ display: "flex", left: 64, position: "absolute", top: 56 }}>
        <OpenGraphLogo size={44} tone={TONE} />
      </div>

      <div
        style={{
          alignItems: "center",
          display: "flex",
          flexDirection: "column",
          fontSize: 128,
          fontWeight: getOpenGraphTitleWeight(`${question.lead}${question.accent ?? ""}`),
          letterSpacing: "-0.055em",
          lineHeight: 1.01,
          paddingTop: 76,
          width: "100%",
        }}
      >
        <TitleHalf centered language={locale} text={question.lead} />
        {question.accent && (
          <TitleHalf
            centered
            color={SHARE_CARD_TONES[TONE].accent}
            language={locale}
            text={question.accent}
          />
        )}
      </div>

      <ShareCardFigure art={{ cast: "zu-cheer" }} bottom={186} right={124} size={200} />

      <GoalField
        action={t("Build my plan")}
        example={t({
          description:
            "Example placeholder in the home goal box after ‘I want to’. It should start with a verb that completes the sentence.",
          message: "learn to draw portraits",
        })}
        lead={t("I want to")}
      />
    </ShareCardField>,
    { ...SHARE_CARD_SIZE, fonts: shareCardFonts, renderer: OWN_PICTURES_RENDERER },
  );
}
