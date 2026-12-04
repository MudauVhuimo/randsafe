-- High-priority subscription rules (priority 15 beats generic UBER transport at priority 25)
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'UBER ONE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'UBER PASS', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'YOUTUBE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'APPLE.COM/BILL', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'ICLOUD', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GOOGLE ONE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'DISNEY', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'SHOWMAX', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'PRIME VIDEO', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'CHATGPT', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'OPENAI', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'CANVA', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GEMINI', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GOOGLE *GOOGLE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GOOGLE STORAGE', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GOOGLE PLAY', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
