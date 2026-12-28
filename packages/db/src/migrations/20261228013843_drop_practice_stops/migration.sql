-- Lessons are practice already, so only an instrument's sets, which are played, still close with one.
DELETE FROM plan_items item USING plans plan
WHERE item.plan_id = plan.id AND item.kind = 'practice'
  AND plan.graph #>> '{courseOutline,instrument}' IS NULL;

UPDATE plans SET settings = settings - 'practice' WHERE settings ? 'practice';
