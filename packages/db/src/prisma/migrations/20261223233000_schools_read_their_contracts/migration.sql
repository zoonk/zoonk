-- What a school or a network signed, for whoever handles its money. Our notes, who we call and why a contract
-- ended stay ours, and nothing here is theirs to change.
ALTER TABLE organization_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON organization_contracts FOR SELECT TO zoonk_schools
  USING (product = 'schools' AND organization_id = ANY ((SELECT current_setting('app.school_ids')::uuid[])::uuid[]));
GRANT SELECT (id, product, state, organization_id, covered_ids, people, price, price_unit, currency, starts_on, ends_on, pay_how, pay_every_months, order_number, file_url, file_name, subscription_id, given_at, created_at, updated_at)
  ON organization_contracts TO zoonk_schools;

ALTER TABLE contract_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY school_read ON contract_payments FOR SELECT TO zoonk_schools
  USING (contract_id IN (SELECT id FROM organization_contracts));
GRANT SELECT (id, contract_id, due_on, amount, paid_on, file_url, file_name, created_at, updated_at) ON contract_payments TO zoonk_schools;
