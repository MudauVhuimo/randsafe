-- Rename pass-through bucket to plain "Transfers & Lending" and use calm Nordic-friendly category accents
UPDATE category
SET name = 'Transfers & Lending', color_hex = '#5E81AC'
WHERE slug = 'reimbursements';

UPDATE category
SET color_hex = '#2B5B84'
WHERE slug = 'subscriptions';

-- Additional digital subscription rules (priority 15 beats generic transport/shopping rules)
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'UBER *ONE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'UBER *PASS', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GOOGLE *YOUTUBE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GOOGLE*YOUTUBE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GOOGLE *GEMINI', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'CLAUDE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'ANTHROPIC', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'MICROSOFT 365', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'ADOBE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GITHUB', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'AMAZON PRIME', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
