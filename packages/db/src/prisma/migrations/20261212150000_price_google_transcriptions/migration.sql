-- Google's transcription models report neither the audio's length nor their tokens, so their calls
-- were stored with no cost. Our own key paid the price the gateway reported for each call, which
-- every one of them kept in "gateway_cost_usd".
UPDATE "ai_calls"
SET "cost_usd" = "gateway_cost_usd"
WHERE "task" = 'transcribe-speech'
  AND "model" LIKE 'google/%'
  AND "cost_usd" IS NULL
  AND "gateway_cost_usd" IS NOT NULL;
