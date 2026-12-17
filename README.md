# Sukari SACCO Payments

Next.js application for the SACCO arrears, net payable and teller governance workflow. It shares the existing `sukari_sacco` PostgreSQL database and Neon Auth identity provider used by Sukari SACCO Accounting.

## Included

- Shared member register and member-account lookup.
- Staff sign-in, email verification and administrator role assignment.
- Server-side role checks for administrator, accountant, teller, credit officer, auditor and board viewer.
- Draft member receipts and payout requests using the existing `receipts` and `payments` tables.
- Global duplicate-reference registry and server-generated receipt/payment numbers.
- Treasury income and teller float issue/return ledger.
- Append-only audit events with actor, action, entity, timestamp and details.
- No sample member or financial data.

## Environment variables

Set these in Vercel Project Settings for all environments:

- `DATABASE_URL`: connection string to the shared `sukari_sacco` database.
- `NEON_AUTH_BASE_URL`: existing shared Neon Auth endpoint.
- `NEON_AUTH_COOKIE_SECRET`: copy the exact existing value from the `sukari-sacco-accounting` Vercel project. Do not generate or rotate it for this app.

Never commit credentials or expose database environment variables to the browser.

## Financial safety status

This app captures transactions as **drafts**, allows administrators and accountants to approve them, but does not mark receipts or payouts as posted, does not issue official posted receipts, and does not create journal entries. The shared chart of accounts currently has no configured accounts. Posting must remain disabled until the SACCO approves account mappings, payment allocation rules, member arrears treatment, loan-repayment allocation and the KES 4,400 retention policy. The existing retention setting is marked `pending_confirmation`.

The prototype's historical 3-month interest formula is not silently applied to production balances. No real payouts or accounting entries should be processed until the SACCO's approved policy and double-entry rules are implemented and tested.

## Development

```bash
npm install
npm run dev
```

## Database

Migration `db/migrations/0001_payments.sql` extends the shared database without creating duplicate member, payment, receipt, or audit tables. The production database also contains the existing `user_profiles`, `audit_log`, `members`, `member_accounts`, `payments`, `receipts`, `journal_entries` and `journal_lines` tables.
