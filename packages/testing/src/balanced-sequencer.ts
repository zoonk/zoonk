import { relative } from "node:path";
import { BaseSequencer, type TestSequencerConstructor, type TestSpecification } from "vitest/node";
import { partitionWeightedItems } from "../../../scripts/e2e/shard-partition.mts";

/** What a file nobody timed is taken for. Most take less. */
const UNTIMED_SECONDS = 1;

const pathOf = ({ moduleId, project }: TestSpecification) =>
  relative(project.vitest.config.root, moduleId);

/** A file can run once in each of several projects. */
const keyOf = (spec: TestSpecification) => `${pathOf(spec)} ${spec.project.name}`;

/**
 * Vitest splits files into shards by a hash of their names, so one shard could get most of the long ones, and CI
 * waits for the last shard. This gives each the same amount of work, and every shard starts with its longest files,
 * so none of them is left running alone at the end.
 *
 * `seconds` is committed beside the suite and never read from an earlier run: each shard is cached by what's in the
 * repository, and one that replayed an older split would leave files that no shard ran.
 */
export function balancedSequencer(
  seconds: Readonly<Record<string, number>>,
): TestSequencerConstructor {
  const weigh = (spec: TestSpecification) => seconds[pathOf(spec)] ?? UNTIMED_SECONDS;

  return class extends BaseSequencer {
    override async shard(specs: TestSpecification[]) {
      const { shard } = this.ctx.config;

      if (!shard) {
        return specs;
      }

      const mine = new Set(
        partitionWeightedItems({
          current: shard.index,
          items: specs.map((spec) => ({ key: keyOf(spec), weight: weigh(spec) })),
          total: shard.count,
        }),
      );

      return specs.filter((spec) => mine.has(keyOf(spec)));
    }

    /** Within each project: files that share a warm worker only do while they follow one another. */
    override async sort(specs: TestSpecification[]) {
      // oxlint-disable-next-line unicorn/no-array-sort -- Vitest's own, which returns a new list.
      const sorted = await super.sort(specs);
      const byProject = Map.groupBy(sorted, ({ project }) => project.name);

      return [...byProject.values()].flatMap((own) => own.toSorted((a, b) => weigh(b) - weigh(a)));
    }
  };
}
