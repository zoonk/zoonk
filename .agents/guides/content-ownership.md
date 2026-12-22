# Whose content it is

Read this before finding, reusing, placing, saving or asking content in core, or adding a table that holds it.

- A course's organization owns every chapter, lesson and question written for it (`organizationId`, null for Zoonk's library, which is the `ai` organization's). Whatever finds, places or asks content compares it for equality, through `library/_utils/content-organization.ts`: a company's content is never used outside its courses, and its courses use nothing else.
- A question or a plan's lesson is picked with the goal's `QuestionBank` (`library/items/question-bank.ts`), which knows whose course teaches each skill. Skills stay shared, so what a learner knows is one record.
- A private row belongs to its owner or, with none, to its organization's members, whose membership is read fresh. A lesson that read private material is saved only for people who may read that material.
- `Goal.organizationId` says a goal started with a company; using a company's course never sets it. No lesson run resumes across that line, and a finished lesson counts toward a company's goal only when its run started with that company.
- What someone brings to a company's page is an `OnboardingDraft` with that company's id, theirs alone: their words, files and name never leave it. Only the need in general words (`BrandProblem`) is shared, and one that still carries a detail of theirs stays a private plan (`brands/problems/`). The course that answers a problem is one chapter of 4 to 10 lessons, and the plan starts and ends with it.
- That course starts where the product's usual customer already is (`Product.customersKnow`, null for zero), never at a level asked or guessed for one person, so there's one course for everyone. Its titles and lessons name the need in general words; one person's case belongs to their opening.
- The lesson that opens such a plan is private and in no course: its plan item says so (`facts.firstStop`), which keeps it first through every replan.
