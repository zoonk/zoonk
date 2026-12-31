import { Moved } from "@/components/app/moved";
import { getCoursePath } from "@/lib/training-paths";

export default function MovedPage({
  params,
}: PageProps<"/[lang]/c/[company]/courses/[training]/still-right">) {
  return (
    <Moved
      params={params}
      to={({ company, training: trainingId }) => getCoursePath({ company, trainingId })}
    />
  );
}
