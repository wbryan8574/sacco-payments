# Sukari SACCO Payments

A web interface for the Sukari SACCO arrears, net payable and teller governance workflow.

## Scope captured from the supplied specification
- Member register and member account balances: arrears, deposits and loans.
- Net payable calculation and payout workflow with a configurable KES 4,400 retained minimum.
- Payment types: net payable payout, arrears, deposits top-up and loan principal repayment.
- Payment channels: FOSA cash counter, M-Pesa Paybill, bank EFT/RTGS and check-off deduction.
- Mandatory transaction reference, receipt generation and printable member transaction history.
- Accountant treasury income recording before teller float allocation.

## Current build status
This first commit is an interactive frontend prototype. It uses browser local storage for demonstration only. It is not yet connected to an authenticated database, M-Pesa, bank APIs, or the Sukari SACCO Accounting application. Do not enter real member or financial data until server-side authentication, authorization, audit logging, backups and transactional posting have been implemented and tested.

## Run locally
Open `index.html` in a browser. For deployment, import this repository into Vercel and use the static site defaults.

## Production requirements before go-live
1. PostgreSQL persistence and server-side validation for every financial mutation.
2. Role-based access for accountant, teller, supervisor and auditor.
3. Immutable posted transactions with controlled reversals, not silent edits/deletes.
4. Unique receipt numbering and idempotency protection for external payment references.
5. Reconciliation, audit trail, backup/restore testing and secure integration credentials.
6. Confirm the SACCO's approved accounting treatment and retention policy. The KES 4,400 minimum is configurable and must be approved by the SACCO.
