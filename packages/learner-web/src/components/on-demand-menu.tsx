"use client";

import { TaskHeaderMenuButton } from "@zoonk/learn/_components/task-header-menu-button";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ComponentType, useState } from "react";
import { loadWhenDrawn } from "./load-when-drawn";
import { useLoadFailed } from "./use-load-failed";

/**
 * The "…" of a page that few people press. Its menu's code loads after the page, or as a pointer or
 * the keyboard reaches it. What `importer` gives takes the button's place at the first press, so it
 * draws a `TaskHeaderMenu` that starts open. `name` is its own.
 */
export function createOnDemandMenu<Props extends object>(
  name: string,
  importer: () => Promise<ComponentType<Props>>,
) {
  const menu = createOnDemand(importer);
  const opener = loadWhenDrawn({ load: () => void menu.load(), opens: name });

  return function OnDemandMenu(props: Props) {
    const loadFailed = useLoadFailed();
    const [isPressed, setIsPressed] = useState(false);
    const Menu = menu.useModule({ enabled: isPressed });
    menu.useLoadAfterPage();

    if (Menu) {
      return <Menu {...props} />;
    }

    const press = async () => {
      setIsPressed(true);

      if (!(await menu.load())) {
        setIsPressed(false);
        loadFailed();
      }
    };

    return (
      <TaskHeaderMenuButton
        {...opener}
        aria-expanded={false}
        aria-haspopup="menu"
        busy={isPressed}
        onClick={() => void press()}
      />
    );
  };
}
