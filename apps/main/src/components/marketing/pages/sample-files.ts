import { getUnderstoodStory } from "@/components/demo/demo-study-story";

const SAMPLES = [
  { sample: "biology", screen: "understood-biology" },
  { sample: "marketing", screen: "understood-marketing" },
  { sample: "notes", screen: "understood-notes" },
] as const;

/** The three files a visitor can try: each one's name, the goal it starts and the screen showing it. */
export function getSampleFiles() {
  return Promise.all(
    SAMPLES.map(async ({ sample, screen }) => {
      const { file, goal } = await getUnderstoodStory(sample);
      return { goal, label: file, screen };
    }),
  );
}
