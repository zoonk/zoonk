import { PublicNotFound } from "@/components/public/public-not-found";
import { NotFoundFrame } from "./not-found-frame";

export default function NotFound() {
  return (
    <NotFoundFrame>
      <PublicNotFound />
    </NotFoundFrame>
  );
}
