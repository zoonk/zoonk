# Whose content it is

Read this before finding, reusing, placing, saving or asking content in core, or adding a table that holds it.

- A course's organization owns every chapter, lesson and question written for it (`organizationId`, null for Zoonk's library, which is the `ai` organization's). Whatever finds, places or asks content compares it for equality, through `library/_utils/content-organization.ts`: a company's content is never used outside its courses, and its courses use nothing else.
- A question or a plan's lesson is picked with the goal's `QuestionBank` (`library/items/question-bank.ts`), which knows whose course teaches each skill. Skills stay shared, so what a learner knows is one record.
- A private row belongs to its owner or, with none, to its organization's members, whose membership is read fresh. A lesson that read private material is saved only for people who may read that material.
- `Goal.organizationId` says a goal started with a company; using a company's course never sets it. No lesson run resumes across that line, and a finished lesson counts toward a company's goal only when its run started with that company.
