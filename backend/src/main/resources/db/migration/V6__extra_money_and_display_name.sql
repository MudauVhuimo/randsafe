-- 3-way Money In: Extra Money (non-allowance top-ups that add 100% to spendable budget without raising Save Target)
INSERT INTO category (slug, name, color_hex, icon_name, spending_group, counts_as_spending, is_system) VALUES
    ('extra-money', 'Extra Money', '#5FA8D3', 'plus.circle', 'EXTRA_INCOME', FALSE, TRUE);

-- Clean, human-readable canonical display name (raw bank description remains preserved for audit/detail)
ALTER TABLE bank_transaction ADD COLUMN display_name VARCHAR(120);
