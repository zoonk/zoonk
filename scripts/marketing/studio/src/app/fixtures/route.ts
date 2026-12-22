import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getDuelStory } from "../../demo/demo-duel-story";
import { getMockReviewStory } from "../../demo/demo-practice-story";
import { illustratedDuel, timed } from "../../store/store-mock";

export async function GET(request: Request) {
  const scene = new URL(request.url).searchParams.get("scene");

  if (!request.headers.get("X-NEXT-INTL-LOCALE")) {
    return Response.json({}, { status: 400 });
  }

  if (scene === "duel") {
    const duel = await getDuelStory({ won: false });
    return Response.json(illustratedDuel(duel, "http://localhost:47638/slits.png").checkpoint);
  }

  if (scene === "mock") {
    const [locale, review] = await Promise.all([getAppLocale(), getMockReviewStory("percent")]);
    return Response.json(timed(review, locale));
  }

  return Response.json({}, { status: 404 });
}
