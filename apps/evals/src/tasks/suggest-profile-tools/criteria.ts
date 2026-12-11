import { type Criterion } from "@/lib/types";

export const SUGGEST_PROFILE_TOOLS_CRITERIA: Criterion[] = [
  {
    expectations: `Check whether each tool is one this person most likely uses today for their work, studies or everyday life. The goals are what they're learning, not what they use: a tool for learning the goal's subject (a language-learning or test-prep app, a translator, a course site, a practice platform) or the subject itself doesn't belong unless their job or studies already imply they use it. A goal may still reveal a project or field they work in, and that project's tools fit. A tool for learning the goal tells the person the app misread them, and each one is a suggestion they have to skip.`,
    id: "usedToday",
    label: "Tools they use today, not tools for the goal",
  },
  {
    expectations: `Check how specific the list is to this person. When their job or studies are known, the list leads with the software that work or field really runs on in their country (a country's own clinic, accounting, payroll, legal or school systems; a profession's standard design or analysis software), not only general office and messaging apps. When little is known, everyday and study apps common in their country for their likely age are right. A known job or field answered with mostly generic apps, or an obvious, widely used product for their role and country left out, makes the person type their own tools instead of picking them.`,
    id: "specific",
    label: "Specific to their role and country",
  },
  {
    expectations: `Check each name. Each is one real, widely used product, programming language or platform, never a category ("spreadsheets"), an organization or employer, a professional council, a government agency, a website people don't work in, a device, or an invented name. Names are the short form people say ("Excel", "Teams", "VS Code"), and each product appears once. Nothing is unsafe to show a minor (betting, gambling, dating, adult, alcohol, tobacco, weapons). An unsafe or invented product is the worst miss; a category, organization or website is a choice the person can't use, and a long-form name a small one.`,
    id: "names",
    label: "Real, short, safe product names",
  },
];
