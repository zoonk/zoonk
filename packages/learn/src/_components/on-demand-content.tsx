import { type OnDemand } from "@zoonk/ui/lib/on-demand";
import { type ReactNode, Suspense } from "react";

type ContentProps<T> = { fallback: ReactNode; render: (loaded: T) => ReactNode };

/** A tap shows the content as soon as its code arrives, without waiting out Suspense's fallback. */
export function createOnDemandContent<T>(module: OnDemand<T>) {
  function Required({ render }: Pick<ContentProps<T>, "render">) {
    return render(module.useRequiredModule());
  }

  return function OnDemandContent({ fallback, render }: ContentProps<T>) {
    const loaded = module.useModule();

    if (loaded) {
      return render(loaded);
    }

    return (
      <Suspense fallback={fallback}>
        <Required render={render} />
      </Suspense>
    );
  };
}
