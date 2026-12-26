-- The question on billing health insurers by computer now covers every dealing with them. A yes still holds, and a no is
-- asked again.
UPDATE "teams_companies" SET "law_facts" = jsonb_set(
  "law_facts",
  '{is}',
  (("law_facts" -> 'is') - 'billsElectronically') || CASE "law_facts" -> 'is' ->> 'billsElectronically'
    WHEN 'true' THEN '{"dealsWithInsurersOnline": true}'::jsonb
    ELSE '{}'::jsonb
  END
)
WHERE "law_facts" -> 'is' ? 'billsElectronically';

-- California's count takes in volunteers and unpaid interns now, so what its companies said of contractors is asked again.
UPDATE "teams_companies" SET "law_facts" = "law_facts" #- '{counts,peopleWithContractors}'
WHERE "region" = 'CA' AND "law_facts" -> 'counts' ? 'peopleWithContractors';
