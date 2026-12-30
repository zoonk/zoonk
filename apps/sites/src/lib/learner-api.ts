import { isUuid } from "@zoonk/utils/uuid";

// New API operations stay closed until their core capability respects the site session.
const operations = new Map<string, string>([
  ["brand-requests/:id/generations", "POST"],
  ["brand-requests/:id/goals", "POST"],
  ["brand-requests/:id", "GET"],
  ["brands/:brandSlug/requests", "POST"],
  ["call-page", "GET,POST"],
  ["catalog/categories", "GET"],
  ["catalog/lessons/:id", "GET"],
  ["catalog/search", "GET"],
  ["challenges/:id/generations", "POST"],
  ["challenges/:id", "GET"],
  ["challenges/:id/starts", "POST"],
  ["chapters/:id/lessons", "GET"],
  ["chapters/:id/questions", "GET,POST"],
  ["chapters/:id", "GET"],
  ["checkpoints/:id/language-call", "GET"],
  ["checkpoints/:id", "GET"],
  ["code-languages", "GET"],
  ["code-runs", "POST"],
  ["countries", "GET"],
  ["courses/:id/chapters", "GET"],
  ["courses/:id/goals", "POST"],
  ["courses/:id", "GET"],
  ["courses", "GET"],
  ["essays/:id/draft", "PUT"],
  ["essays/:id", "GET"],
  ["essays/:id/starts", "POST"],
  ["essays/:id/submissions", "POST"],
  ["essays/attempts/:id", "GET"],
  ["feedback", "POST"],
  ["generations/:generationId/events", "GET"],
  ["generations/:generationId", "GET"],
  ["goals/:id/alphabet-skips", "POST"],
  ["goals/:id/area-practice", "POST"],
  ["goals/:id/buddy/conversations/:id/questions", "GET,POST"],
  ["goals/:id/buddy/conversations/:id", "DELETE"],
  ["goals/:id/buddy/conversations", "GET"],
  ["goals/:id/calls", "GET"],
  ["goals/:id/chapters/:id/lesson-maps", "GET"],
  ["goals/:id/chapters/:id/mind-map/generations", "POST"],
  ["goals/:id/chapters/:id/mind-map/status", "GET"],
  ["goals/:id/chapters/:id/mind-map", "GET"],
  ["goals/:id/chapters/:id", "GET"],
  ["goals/:id/exam", "GET"],
  ["goals/:id/exam-result", "PUT"],
  ["goals/:id/explanation", "GET"],
  ["goals/:id/generations", "GET,POST"],
  ["goals/:id/language-level-test/answers", "POST"],
  ["goals/:id/language-level-test/attempts", "POST"],
  ["goals/:id/language-level-test/completions", "POST"],
  ["goals/:id/language-level-test/generations", "POST"],
  ["goals/:id/language-level-test", "GET"],
  ["goals/:id/language-progress", "GET"],
  ["goals/:id/language-today", "GET"],
  ["goals/:id/language-units", "GET"],
  ["goals/:id/map", "GET"],
  ["goals/:id/mind-maps/saved", "POST"],
  ["goals/:id/mock-deferrals", "POST"],
  ["goals/:id/mock-writing", "GET"],
  ["goals/:id/mocks", "GET,POST"],
  ["goals/:id/next/preparations", "POST"],
  ["goals/:id/next", "GET"],
  ["goals/:id/next-level", "POST"],
  ["goals/:id/onboarding/answers", "POST"],
  ["goals/:id/onboarding", "GET"],
  ["goals/:id/placement/answers", "POST"],
  ["goals/:id/placement/completion", "POST"],
  ["goals/:id/placement", "GET,PATCH"],
  ["goals/:id/placement/sittings", "POST"],
  ["goals/:id/plan/additions", "POST"],
  ["goals/:id/plan/bases-advice", "POST"],
  ["goals/:id/plan/change-previews", "POST"],
  ["goals/:id/plan/changed-since", "GET"],
  ["goals/:id/plan/changes/:id", "POST"],
  ["goals/:id/plan/changes", "POST"],
  ["goals/:id/plan/chapter-lessons", "POST"],
  ["goals/:id/plan/exam-choices", "POST"],
  ["goals/:id/plan/own-level", "POST"],
  ["goals/:id/plan", "GET"],
  ["goals/:id/plan-reveal/views", "POST"],
  ["goals/:id/progress", "GET"],
  ["goals/:id/pronunciation-reviews", "GET"],
  ["goals/:id", "PATCH"],
  ["goals/:id/saved-lessons", "GET,POST"],
  ["goals/:id/skills/:id/outline/generations", "POST"],
  ["goals/:id/skills/:id/outline", "GET"],
  ["goals/:id/speaking-paper", "GET"],
  ["goals/:id/stages/:stageId", "GET"],
  ["goals/:id/stages", "GET"],
  ["goals/:id/stop-skips", "POST"],
  ["goals/:id/stops", "POST"],
  ["goals/:id/subjects/:subjectKey/questions", "GET,POST"],
  ["goals/:id/syllabus", "GET"],
  ["goals/:id/test-outs/:id/answers", "POST"],
  ["goals/:id/test-outs/:id/completions", "POST"],
  ["goals/:id/test-outs/:id", "GET"],
  ["goals/:id/test-outs", "POST"],
  ["goals/:id/unit-calls", "GET"],
  ["goals/:id/upload-request", "DELETE"],
  ["goals/:id/writing-blocks", "POST"],
  ["goals", "GET,POST"],
  ["items/:id/questions", "GET,POST"],
  ["language-conversations/:id/calls/:id/end", "POST"],
  ["language-conversations/:id/calls/:id/sdp", "POST"],
  ["language-conversations/:id/calls", "POST"],
  ["language-conversations/:id/completions", "POST"],
  ["language-conversations/:id/objective-checks", "POST"],
  ["language-conversations/:id/questions", "GET,POST"],
  ["language-conversations/:id", "GET"],
  ["language-conversations", "POST"],
  ["language-units/:id", "GET"],
  ["learn", "GET"],
  ["lessons/:id/questions", "GET,POST"],
  ["library/lessons/:id/clock", "POST"],
  ["library/lessons/:id/completions", "POST"],
  ["library/lessons/:id/fit", "GET"],
  ["library/lessons/:id/generations", "POST"],
  ["library/lessons/:id/place", "POST"],
  ["library/lessons/:id/progress", "GET"],
  ["library/lessons/:id/readiness", "GET"],
  ["library/lessons/:id/redrafts", "POST"],
  ["library/lessons/:id", "GET"],
  ["library/lessons/:id/starts", "POST"],
  ["library/lessons/regenerations", "POST"],
  ["material-questions", "POST"],
  ["me/allowance", "GET"],
  ["me/brands/:brandSlug/follow", "DELETE,GET,PUT"],
  ["me/completed-lessons", "GET"],
  ["me/learning-profile", "GET,PATCH"],
  ["me/onboarding-resume", "GET"],
  ["me/openings/:id/known-lines", "GET"],
  ["me/products/:id/follow", "DELETE,GET,PUT"],
  ["me/summary", "GET"],
  ["mocks/:id/answers", "PUT"],
  ["mocks/:id/break-ends", "POST"],
  ["mocks/:id/essay-grades", "POST"],
  ["mocks/:id/export", "GET"],
  ["mocks/:id/finishes", "POST"],
  ["mocks/:id/plan-changes", "POST"],
  ["mocks/:id/plays", "POST"],
  ["mocks/:id/questions", "GET,POST"],
  ["mocks/:id", "GET"],
  ["mocks/:id/sections/:section/submissions", "POST"],
  ["mocks/:id/speaking", "POST"],
  ["pronunciation-reviews/:id/answers", "POST"],
  ["pronunciation-rounds/:id/completions", "POST"],
  ["questions/:id/answers", "POST"],
  ["questions/:id", "GET"],
  ["ready-lessons", "GET"],
  ["research/:id", "GET"],
  ["research", "POST"],
  ["sources/:id", "GET"],
  ["speech-clips", "POST"],
  ["spoken-takes/:id/dispute", "POST"],
  ["spoken-takes/:id/recording", "POST"],
  ["steps/:id/answer-explanations", "POST"],
  ["steps/:id/checks", "POST"],
  ["steps/:id/hints", "POST"],
  ["steps/:id/spoken-answers", "POST"],
  ["study-sessions/:id/blocks/:id/answers", "POST"],
  ["study-sessions/:id/blocks/:id/completions", "GET,POST"],
  ["study-sessions/:id/blocks/:id", "GET"],
  ["study-sessions/:id/blocks/:id/say-it-answers", "POST"],
  ["teaching-changes/:id/decisions", "POST"],
  ["today", "GET"],
  ["uploads", "POST"],
  ["uploads/tokens", "POST"],
]);

function segment(value: string, index: number, parts: string[]) {
  const parent = parts[index - 1];

  if (parent === "generations") {
    return ":generationId";
  }

  if (parent === "brands") {
    return ":brandSlug";
  }

  if (parent === "stages") {
    return ":stageId";
  }

  if (parent === "subjects") {
    return ":subjectKey";
  }

  if (parent === "sections" && /^\d+$/u.test(value)) {
    return ":section";
  }

  return isUuid(value) ? ":id" : value;
}

export function isLearnerOperation(pathname: string, method: string) {
  if (pathname.includes("%") || pathname.includes(":") || pathname.includes("//")) {
    return false;
  }

  const route = pathname
    .slice("/v1/".length)
    .split("/")
    .map((part, index, parts) => segment(part, index, parts))
    .join("/");

  return operations.get(route)?.split(",").includes(method) ?? false;
}
