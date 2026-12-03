-- Default Randsafe SA student categories
INSERT INTO category (slug, name, color_hex, icon_name, spending_group, counts_as_spending, is_system) VALUES
    ('groceries',          'Groceries',           '#10B981', 'cart',              'ESSENTIAL',        TRUE,  TRUE),
    ('takeaways-dining',   'Takeaways & Dining',  '#F97316', 'fork.knife',        'WANT',             TRUE,  TRUE),
    ('transport',          'Transport',           '#3B82F6', 'car',               'ESSENTIAL',        TRUE,  TRUE),
    ('data-airtime',       'Data & Airtime',      '#06B6D4', 'antenna.radiowaves.left.and.right', 'ESSENTIAL', TRUE, TRUE),
    ('subscriptions',      'Subscriptions',       '#8B5CF6', 'repeat',            'ESSENTIAL',        TRUE,  TRUE),
    ('education',          'Education',           '#14B8A6', 'book',              'ESSENTIAL',        TRUE,  TRUE),
    ('shopping-personal',  'Shopping & Personal', '#EC4899', 'bag',               'WANT',             TRUE,  TRUE),
    ('entertainment',      'Entertainment',       '#EAB308', 'gamecontroller',    'WANT',             TRUE,  TRUE),
    ('cash-withdrawal',    'Cash Withdrawal',     '#64748B', 'banknote',          'ESSENTIAL',        TRUE,  TRUE),
    ('bank-fees',          'Bank Fees',           '#EF4444', 'exclamationmark.triangle', 'FEE',       TRUE,  TRUE),
    ('savings-transfers',  'Savings & Transfers', '#22C55E', 'arrow.left.arrow.right', 'SAVINGS_TRANSFER', FALSE, TRUE),
    ('income-allowance',   'Income & Allowance',  '#34D399', 'arrow.down.circle', 'INCOME',           FALSE, TRUE),
    ('refunds',            'Refunds',             '#38BDF8', 'arrow.uturn.backward.circle', 'INCOME', FALSE, TRUE),
    ('other',              'Other',               '#94A3B8', 'tag',               'WANT',             TRUE,  TRUE);

-- Default budget settings: allowance on 22nd (or preceding Friday if weekend), Focused (60% of surplus), pending included
INSERT INTO budget_settings (id, cycle_start_day, adjust_weekend_to_previous_friday, savings_intensity, include_pending_in_safe_to_spend, updated_at)
VALUES (1, 22, TRUE, 'FOCUSED', TRUE, CURRENT_TIMESTAMP);

-- Starter SA student categorisation rules (priority 10..90; user custom rules can use 1..9 or any priority)
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'CHECKERS', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'groceries';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'PICK N PAY', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'groceries';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'SHOPRITE', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'groceries';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'WOOLWORTHS', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'groceries';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'SPAR', 25, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'groceries';

INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'KFC', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'takeaways-dining';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'NANDO', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'takeaways-dining';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'MCDONALD', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'takeaways-dining';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'DEBONAIRS', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'takeaways-dining';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'STEERS', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'takeaways-dining';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'UBER EATS', 15, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'takeaways-dining';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'MR D', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'takeaways-dining';

INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'UBER', 30, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'transport';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'BOLT', 30, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'transport';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GAUTRAIN', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'transport';

INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'VODACOM', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'data-airtime';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'MTN', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'data-airtime';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'TELKOM', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'data-airtime';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'CELL C', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'data-airtime';

INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'NETFLIX', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'SPOTIFY', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'YOUTUBE', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'GOOGLE*ONE', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
INSERT INTO category_rule (category_id, match_field, match_type, pattern, priority, active, created_at)
SELECT id, 'ANY', 'CONTAINS', 'APPLE.COM/BILL', 20, TRUE, CURRENT_TIMESTAMP FROM category WHERE slug = 'subscriptions';
