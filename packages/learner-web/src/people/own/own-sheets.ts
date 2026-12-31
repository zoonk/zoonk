"use client";

import { createOnDemandSheet } from "../../components/on-demand-sheet";

export const cvSheet = createOnDemandSheet("cv-sheet", () =>
  import("./cv-sheet").then((mod) => mod.CvSheet),
);

export const detailsSheet = createOnDemandSheet("details-sheet", () =>
  import("./details-sheet").then((mod) => mod.DetailsSheet),
);

export const orderSheet = createOnDemandSheet("order-sheet", () =>
  import("./order-sheet").then((mod) => mod.OrderSheet),
);

export const photoSheet = createOnDemandSheet("photo-sheet", () =>
  import("./photo-sheet").then((mod) => mod.PhotoSheet),
);

export const publishSheet = createOnDemandSheet("publish-sheet", () =>
  import("./publish-sheet").then((mod) => mod.PublishSheet),
);

export const seenSheet = createOnDemandSheet("seen-sheet", () =>
  import("./publish-sheet").then((mod) => mod.SeenSheet),
);

export const shareSheet = createOnDemandSheet("share-sheet", () =>
  import("./share-sheet").then((mod) => mod.ShareSheet),
);

export const unpublishDialog = createOnDemandSheet("unpublish-dialog", () =>
  import("./unpublish-dialog").then((mod) => mod.UnpublishDialog),
);

export const roleSheet = createOnDemandSheet("role-sheet", () =>
  import("./role-sheet").then((mod) => mod.RoleSheet),
);

export const projectSheet = createOnDemandSheet("project-sheet", () =>
  import("./project-sheet").then((mod) => mod.ProjectSheet),
);

export const addSkillSheet = createOnDemandSheet("add-skill-sheet", () =>
  import("./skill-sheets").then((mod) => mod.AddSkillSheet),
);

export const editSkillSheet = createOnDemandSheet("edit-skill-sheet", () =>
  import("./skill-sheets").then((mod) => mod.EditSkillSheet),
);

export const addInterestSheet = createOnDemandSheet("add-interest-sheet", () =>
  import("./add-interest-sheet").then((mod) => mod.AddInterestSheet),
);

export const interestSheet = createOnDemandSheet("interest-sheet", () =>
  import("./interest-sheet").then((mod) => mod.InterestSheet),
);
