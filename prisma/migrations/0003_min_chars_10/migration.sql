-- Feedback minimum is now 10 characters. Older databases stored 80 (characters) or a word minimum in the settings row.
UPDATE "Setting"
SET "value" = ("value" - 'minWords') || '{"minChars": 10}'::jsonb
WHERE "key" = 'main';
