-- Applied to the shared sukari_sacco database on 2026-12-17.
ALTER TABLE public.receipts ADD COLUMN IF NOT EXISTS transaction_category text NOT NULL DEFAULT 'member_deposit';
ALTER TABLE public.receipts ADD COLUMN IF NOT EXISTS teller_user_id uuid REFERENCES neon_auth."user"(id) ON DELETE RESTRICT;
ALTER TABLE public.receipts ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES neon_auth."user"(id) ON DELETE RESTRICT;
ALTER TABLE public.receipts ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE public.receipts ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS transaction_category text NOT NULL DEFAULT 'net_payable_payout';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS teller_user_id uuid REFERENCES neon_auth."user"(id) ON DELETE RESTRICT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '';
ALTER TABLE public.receipts DROP CONSTRAINT IF EXISTS receipts_status_check;
ALTER TABLE public.receipts ADD CONSTRAINT receipts_status_check CHECK (status = ANY (ARRAY['draft'::text, 'approved'::text, 'posted'::text, 'voided'::text]));
ALTER TABLE public.receipts ADD CONSTRAINT receipts_transaction_category_check CHECK (transaction_category = ANY (ARRAY['member_deposit'::text, 'arrears_contribution'::text, 'loan_repayment'::text, 'other_contribution'::text]));
ALTER TABLE public.payments ADD CONSTRAINT payments_transaction_category_check CHECK (transaction_category = ANY (ARRAY['net_payable_payout'::text, 'member_refund'::text, 'other_payout'::text]));
CREATE TABLE IF NOT EXISTS public.payment_reference_registry (external_reference text PRIMARY KEY, record_type text NOT NULL CHECK (record_type = ANY (ARRAY['receipt'::text, 'payment'::text])), record_id uuid NOT NULL, created_by uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.treasury_movements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), movement_type text NOT NULL CHECK (movement_type = ANY (ARRAY['income'::text, 'float_issue'::text, 'float_return'::text, 'adjustment'::text])), amount numeric(14,2) NOT NULL CHECK (amount > 0), teller_user_id uuid REFERENCES neon_auth."user"(id) ON DELETE RESTRICT, reference text NOT NULL UNIQUE, notes text NOT NULL DEFAULT '', created_by uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now());
CREATE SEQUENCE IF NOT EXISTS public.sacco_receipt_number_seq START WITH 1;
CREATE SEQUENCE IF NOT EXISTS public.sacco_payment_number_seq START WITH 1;
CREATE INDEX IF NOT EXISTS audit_log_occurred_at_idx ON public.audit_log (occurred_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON public.audit_log (entity_type, entity_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS receipts_member_received_idx ON public.receipts (member_id, received_at DESC);
CREATE INDEX IF NOT EXISTS payments_member_created_idx ON public.payments (member_id, created_at DESC);

-- Keep audit history append-only for all application roles.
CREATE OR REPLACE FUNCTION public.reject_audit_log_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$;
CREATE TRIGGER audit_log_append_only
BEFORE UPDATE OR DELETE ON public.audit_log
FOR EACH ROW EXECUTE FUNCTION public.reject_audit_log_mutation();
