import "server-only";
import { askApi } from "../../follow-ups/ask-api";
import { type PageJob } from "./request-page";

export async function startPages(jobs: PageJob[]): Promise<void> {
  if (jobs.length > 0) {
    await askApi({ input: { jobs }, path: "brand-pages/start" });
  }
}
