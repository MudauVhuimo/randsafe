-- Separate pass-through deposits / friend repayments / earmarked money from true allowance income
INSERT INTO category (slug, name, color_hex, icon_name, spending_group, counts_as_spending, is_system) VALUES
    ('reimbursements', 'Reimbursements & Lending', '#007AFF', 'arrow.left.arrow.right', 'PASS_THROUGH', FALSE, TRUE);

-- Refunds should never inflate allowance income
UPDATE category SET spending_group = 'PASS_THROUGH' WHERE slug = 'refunds';
