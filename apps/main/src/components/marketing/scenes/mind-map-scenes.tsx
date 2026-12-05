import { ProductWindow } from "@/components/public/product-window";
import { getExtracted } from "next-intl/server";
import { SceneBody, SceneHead } from "./scene-kit";

type MindMapBranch = { leaves: string[]; title: string };

function MindMapLeaves({ leaves }: { leaves: string[] }) {
  return (
    <ul className="ms-4 mt-2 flex flex-col gap-1.5 border-s ps-4">
      {leaves.map((leaf) => (
        <li className="text-muted-foreground text-sm" key={leaf}>
          {leaf}
        </li>
      ))}
    </ul>
  );
}

function MindMapCard({
  branches,
  center,
  title,
}: {
  branches: MindMapBranch[];
  center: string;
  title: string;
}) {
  return (
    <ProductWindow>
      <SceneHead title={title} />
      <SceneBody>
        <div className="flex flex-col items-start">
          <span className="bg-kind-mind-map/15 text-foreground ring-kind-mind-map/50 rounded-lg px-3.5 py-2 text-base font-semibold ring-1 ring-inset">
            {center}
          </span>
          <ul className="border-kind-mind-map/40 ms-5 mt-0 flex flex-col gap-3 border-s-[1.5px] ps-5 pt-3">
            {branches.map((branch) => (
              <li className="relative" key={branch.title}>
                <span className="bg-kind-mind-map/40 absolute top-4 -left-5 h-[1.5px] w-5" />
                <span className="ring-border inline-flex rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-inset">
                  {branch.title}
                </span>
                <MindMapLeaves leaves={branch.leaves} />
              </li>
            ))}
          </ul>
        </div>
      </SceneBody>
    </ProductWindow>
  );
}

export async function MindMap() {
  const t = await getExtracted("marketing");

  return (
    <MindMapCard
      branches={[
        {
          leaves: [t("Up 20%: × 1.2"), t("Down 20%: × 0.8")],
          title: t("A change is a multiplier"),
        },
        { leaves: [t("× 1.2 × 0.8 = 0.96")], title: t("Changes in a row multiply") },
        { leaves: [t("Same percent up, then down")], title: t("Why it ends lower") },
      ]}
      center={t("Percent change")}
      title={t("Mind map · Percent change")}
    />
  );
}

export async function ChapterMindMap() {
  const t = await getExtracted("marketing");

  return (
    <MindMapCard
      branches={[
        { leaves: [t("A part of 100"), t("Percent of a number")], title: t("What a percent is") },
        { leaves: [t("Up and down in a row")], title: t("Percent change") },
        { leaves: [t("Sale prices"), t("Markups")], title: t("Discounts and markups") },
      ]}
      center={t("Percentages")}
      title={t("Mind map · Chapter 2: Percentages")}
    />
  );
}

export async function MatrixMindMap() {
  const t = await getExtracted("marketing");

  return (
    <MindMapCard
      branches={[
        { leaves: [t("(2×3)(3×2) gives a 2×2")], title: t("The inside sizes must match") },
        {
          leaves: [t("Each entry is a row of the first times a column of the second")],
          title: t("Row times column"),
        },
        { leaves: [t("AB is usually not BA")], title: t("Order matters") },
      ]}
      center={t("Matrix multiplication")}
      title={t("Mind map · Matrix multiplication")}
    />
  );
}
