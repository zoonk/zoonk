export type PolicyVariant = {
  course: "airline" | "food" | "forklift";
  id: string;
  /** Words only a rule nobody learns any more has on its page. */
  missing?: string[];
  /** The line that teaches a rule goes to the end of another lesson, by its position. */
  moved?: Record<string, number>;
  /** What the line that teaches a rule says instead, or null when it's gone. */
  said?: Record<string, string | null>;
};
