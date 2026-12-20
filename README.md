# CryptoBitWallet

Run npm ci and npm run dev with Node 22.12+ or 24. Use npm run build for Cloudflare Pages, output directory dist. Use the actual GitHub branch containing the code. This workspace started with no remote.

## Before launch

1. Review setup.sql and run it once in the Supabase SQL editor for project eltpdhttdrwpeajncvtq. It adds a new activity table and admin account listing function. The administrator is the supplied Supabase Auth UID. To change admin, update both database checks and the UI check together. The UI check only controls navigation.
2. Enable email and password login and email confirmation. Set the Auth Site URL to the deployed origin. Allow the local URL during development. Sign in at /admin with the existing account. Use a separate regular test account to check isolation.
3. Set VITE_WALLETCONNECT_PROJECT_ID in the Pages build environment and local .env.local for QR support. Allow the deployed domain in Reown and rebuild. Browser extensions work without it. Never put server keys in VITE variables.
4. Verify with two test accounts that each sees only its own events and that admin_accounts returns no users to regular accounts. Test denial of wallet access, a Sepolia transfer and lookup of the resulting hash. Check recipient, value, chain and confirmations independently before treating any transaction as settled.
5. Review privacy disclosures, data retention, email delivery and admin MFA before public use.

## Scope

ETH balances are snapshots. Reconnect after changing account or network. Activity is app history, not the complete on-chain history. Transactions are sent only on Sepolia. The app uses public Ethereum and Sepolia RPC endpoints for lookups. Connection events do not prove address ownership. Wallet permissions can be revoked in the wallet. Messages are visible to the admin for follow-up by email. There is no automatic settlement or custody.
