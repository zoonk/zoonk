/** Adds the "Build my plan" button to the studio's goal box, which shows without it. */
import { type Page } from "@playwright/test";

/** `look` is the classes of the app's own main button, which the box's button wears at its own size. */
export const addGoalButton = (page: Page, button: { look: string; words: string }) =>
  page.evaluate(({ look, words }) => {
    const element = document.createElement("button");
    element.type = "button";
    element.className = look;
    element.classList.remove("w-full", "flex-1", "grow");
    element.classList.add("shrink-0", "grow-0", "basis-auto", "rounded-md", "px-4");
    element.textContent = words;
    document.querySelector("[data-slot=goal-field]")?.lastElementChild?.append(element);
  }, button);
