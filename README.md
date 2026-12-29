# Benefix — Node.js app

Daily money tracker: expenses, wallet, dues. Mobile-first, exact same design as the reference.
**All data is stored on the device (browser localStorage). Nothing is sent to any server.**

## Run

No dependencies to install:

```bash
node server.js
```

or

```bash
npm start
```

Then open **http://localhost:3000** (set `PORT` to change the port: `PORT=5000 node server.js`).

## Pages

| Route | Page |
| --- | --- |
| `/` | Home — balance, money in/out this month, spending breakdown, 6-month chart |
| `/expenses` | Expense add + list (period filters, week starts Saturday, category filter, search) |
| `/wallet` | Wallet — balance, add money/expense, this month totals, history with running balance |
| `/dues` | Due list — You will get / You will pay, tabs, search, overdue highlight |
| `/dues/person?p=<id>` · `dues-person.html?p=<id>` | One person's due history, Settle, edit/delete person |
| `/settings` | Hide balance, export/restore CSV backup, delete all data |

## Data

Stored in localStorage keys:

- `benefix_transactions` — income and expense records (`amount_paisa` integers)
- `benefix_people` — people for dues (name, phone and address — phone/address optional)
- `benefix_due_entries` — due entries (a dues entry that updates the wallet **is** the wallet record — saved, edited and deleted together)
- `benefix_settings` — hide-balance preference

Clicking any record opens a **details sheet** with every field (amount, category/source, date, note, wallet effect, timestamps) plus Edit and Delete actions.

Balances are always calculated from records. Amounts: integers in paisa, shown as `৳1,25,000` (lakh grouping, `.00` hidden), max ৳10,00,00,000.

**Deploying?** See [DEPLOY.md](DEPLOY.md) — Render/Railway, static hosts, or a VPS.

**Offline**: the app requires internet — with no connection it shows a "No internet connection" page with a Reload button. Saving is disabled while offline. Clearing the app/browser data erases all records — the same notice is in Settings → About.
