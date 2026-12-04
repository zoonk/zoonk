import { BLOG_URL } from "@zoonk/utils/url";
import { redirect } from "next/navigation";

export function GET() {
  redirect(BLOG_URL);
}
