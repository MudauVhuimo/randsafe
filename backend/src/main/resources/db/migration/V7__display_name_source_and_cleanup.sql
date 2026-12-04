ALTER TABLE bank_transaction
    ADD COLUMN display_name_source VARCHAR(16) NOT NULL DEFAULT 'RULE';
