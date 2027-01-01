"use client";

import { type MenuPress } from "@zoonk/learn/_components/task-header-menu";
import { TaskHeaderMenuButton } from "@zoonk/learn/_components/task-header-menu-button";
import { useLoadFailed } from "@zoonk/learn/_utils/use-load-failed";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ComponentType, useState } from "react";
import { loadWhenDrawn } from "./load-when-drawn";

/**
 * The "…" of a page that few people press. Its menu's code loads after the page, or as a pointer or
 * the keyboard reaches it. What `importer` gives takes the button's place at the first press, so it
 * draws a `TaskHeaderMenu` with the `opensWith` it gets. `name` is its own.
 */
export function createOnDemandMenu<Props extends object>(
  name: string,
  importer: () => Promise<ComponentType<Props & { opensWith: MenuPress }>>,
) {
  const menu = createOnDemand(importer);
  const opener = loadWhenDrawn({ load: () => void menu.load(), opens: name });

  return function OnDemandMenu(props: Props) {
    const loadFailed = useLoadFailed();
    const [pressed, setPressed] = useState<MenuPress | null>(null);
    const Menu = menu.useModule({ enabled: pressed !== null });
    menu.useLoadAfterPage();

    if (Menu && pressed) {
      return <Menu {...props} opensWith={pressed} />;
    }

    const press = async (by: MenuPress) => {
      setPressed(by);

      if (!(await menu.load())) {
        setPressed(null);
        loadFailed();
      }
    };

    return (
      <TaskHeaderMenuButton
        {...opener}
        aria-expanded={false}
        aria-haspopup="menu"
        busy={pressed !== null}
        onClick={({ detail }) => void press(detail === 0 ? "key" : "pointer")}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            void press("key");
          }
        }}
      />
    );
  };
}
