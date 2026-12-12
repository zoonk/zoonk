"use client";

import { MockScoreCard } from "@zoonk/learn/mock/mock-result-view";
import { useMockVerdict } from "@zoonk/learn/mock/use-mock-verdict";
import { type DemoMockStory } from "./demo-mock";

export function DemoMockResult({ mock }: { mock: DemoMockStory }) {
  const { counts, result } = mock;
  const verdict = useMockVerdict({ result, verdict: mock.verdict });

  return (
    <div className="pt-2 pb-8">
      <MockScoreCard counts={counts} result={result} title={mock.title} verdict={verdict} />
    </div>
  );
}
