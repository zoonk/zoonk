import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";

/** Whom to call before we believe anyone about a school. */
export function OfficialContact({
  official,
}: {
  official: SchoolCustomerDetail["school"]["official"];
}) {
  if (!official) {
    return "In no official list. Find its phone somewhere they don’t control.";
  }

  const { email, name, phone, town } = official;

  return (
    <span className="flex flex-col gap-0.5">
      <span>{[name, town].filter(Boolean).join(", ")}</span>
      {phone && <a href={`tel:${phone.replaceAll(/[^\d+]/gu, "")}`}>{phone}</a>}
      {email && <a href={`mailto:${email}`}>{email}</a>}
      {!phone && !email && (
        <span className="text-muted-foreground">No phone or email in the list.</span>
      )}
    </span>
  );
}
