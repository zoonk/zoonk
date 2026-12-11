/**
 * Passages of ASRM's 2026 committee opinion on recurrent pregnancy loss, copied from its page
 * (asrm.org, read 2026-12-11), as a lesson's linked guideline gives them. "…" marks text left out.
 * It doesn't say what the 2012 opinion required, so a lesson or an answer can't either.
 */
export const ASRM_RECURRENT_LOSS_2026 = {
  text: [
    "Recurrent pregnancy loss: a committee opinion. This replaces the previous document, titled, “Evaluation and treatment of recurrent pregnancy loss: a committee opinion,” last published in 2012. (Fertil Steril® 2026;125:1023–41.)",
    "ASRM defines recurrent pregnancy loss (RPL) as the spontaneous loss of two or more pregnancies, excluding confirmed molar or ectopic pregnancies. Pregnancies confirmed by urinary or blood human chorionic gonadotropin (HCG) are sufficient. Ultrasound or tissue confirmation is not required, as access to early pregnancy ultrasound and care is variable across patient populations. … it has been established that biochemical pregnancy losses confer a similar impact on recurrence risk as clinical losses …",
    "… clinicians are urged to use their judgment on when to initiate a partial or complete workup … in the setting of nonconsecutive miscarriages … ASRM now recommends offering a genetic evaluation of miscarriage tissue to all patients … experiencing their second miscarriage or with a history of recurrent miscarriage.",
  ].join("\n\n"),
  title: "Recurrent pregnancy loss: a committee opinion (ASRM Practice Committee, 2026)",
};

/** The same passages as a lesson writer's `SOURCES` block. */
export const ASRM_RECURRENT_LOSS_2026_SOURCES = `<page ref="S1:1" of="${ASRM_RECURRENT_LOSS_2026.title}">
${ASRM_RECURRENT_LOSS_2026.text}
</page>`;
