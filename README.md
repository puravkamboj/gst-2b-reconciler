# GSTR-2B vs. Purchase Register Reconciler (`gst-2b-reconciler`)

[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-emerald.svg)](#)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18-blue.svg)](#)

**Compare your GST Portal `GSTR-2B` file against your Tally/Excel Purchase Register in seconds — right inside your browser or terminal, without uploading confidential GST data to any server.**

> **No coding needed? Use the free browser tool right here:**  
> **https://puravkamboj.com/tools/gstr2b-reconciler/**  
> *(Everything runs 100% on your device. Your supplier invoices never leave your computer.)*

---

## Why I Built This

Every month before filing **GSTR-3B**, accountants, CAs, and business owners have to answer one stressful question:

> *"Which supplier bills can I safely claim GST credit (ITC) on — and which suppliers still haven't filed their GSTR-1?"*

Doing this manually in Excel VLOOKUP breaks whenever:
- One file writes `SGT/26-27/0101` and the other writes `SGT-26-27-101`
- A clerk drops a leading zero or makes a `₹0.50` rounding difference
- A supplier's 15-digit **GSTIN** has a single mistyped character

Paid SaaS tools solve this, **but ask you to upload all your private purchase data to their servers**. This open-source tool runs completely offline and gives you an instant, plain-English action sheet — plus ready-to-send **WhatsApp reminder messages** for suppliers whose bills are missing!

---

## Who Is This For?

- **Business owners & wholesalers:** Protect your GST cash flow by never accidentally claiming credit on missing vendor bills.
- **Accountants & CA offices:** Reconcile monthly GSTR-2B JSON files in seconds with zero privacy concerns.
- **Developers:** Reuse the clean zero-dependency matching engine & official Mod-36 GSTIN check-digit validator inside your own ERP.

---

## What It Catches Automatically

1. **Safe to Claim (`MATCHED`)** — Present in both GSTR-2B and your books within your rounding tolerance (`₹1`–`₹10`).
2. **Amount Mismatch (`MISMATCH`)** — Found in both, but the taxable value, GST amount, or total differs. Shows the exact rupee difference.
3. **Missing in Books (`MISSING_IN_BOOKS`)** — Shows up in GSTR-2B, but missing from your Tally/Excel register (possible unclaimed ITC).
4. **Hold ITC — Missing in 2B (`MISSING_IN_2B`)** — In your books, but your supplier hasn't filed GSTR-1 yet. Generates a ready **WhatsApp follow-up message** grouped per vendor!
5. **Invalid GSTIN Check Digits** — Uses the official Indian **Mod-36 checksum formula** (not just basic regex) to catch mistyped vendor GSTINs.
6. **Smart Fuzzy Matching** — Matches invoices even when slashes, dashes, spaces, or leading zeros differ (e.g., `SGT/26-27/0101` == `SGT-26-27-101`).

---

## How to Use It

### Option 1 — Easy Way (In Your Browser, No Setup)
1. Download your **GSTR-2B JSON** from **`gst.gov.in`** → *Returns Dashboard* → *Select Month* → *GSTR-2B* → *Download JSON*.
2. Export your **Purchase Register CSV** from Tally or Excel (*File → Save As → CSV*).
3. Open **https://puravkamboj.com/tools/gstr2b-reconciler/** and drop both files in.
4. Review the color-coded summary, download the **Excel/CSV Action Report**, and copy/send **WhatsApp reminders** to vendors with missing bills.

### Option 2 — Developer / Command-Line Way (Node.js ≥ 18)
Zero dependencies — no `npm install` needed:

```bash
git clone https://github.com/puravkamboj/gst-2b-reconciler.git
cd gst-2b-reconciler

# Reconcile GSTR-2B JSON (or CSV) against Purchase Register CSV
node ./bin/gst2b.js reconcile examples/sample-gstr2b.json examples/sample-purchases.csv --tolerance 1 -o report.csv

# Verify any single Indian GSTIN (with official Mod-36 checksum + State + PAN)
node ./bin/gst2b.js check-gstin 06ABCDE1234F1Z5
```

### Option 3 — Import as a JavaScript Library

```js
import { reconcileGstr2b, reconciliationToCsv, validateGstin } from './src/gst2bReconciler.js'

const result = reconcileGstr2b(gstr2bJsonString, purchaseCsvString, { tolerance: 1 })
console.log(result.summary)          // Safe ITC, At-Risk ITC, Unclaimed ITC
console.log(result.vendorFollowUps)  // Ready-to-send WhatsApp messages per vendor

const csvReport = reconciliationToCsv(result.rows)
```

---

## Running the Automated Tests

```bash
npm test
```

## Privacy Guarantee

- **Zero dependencies**
- **Zero network requests**
- **Zero data stored or uploaded**
- All GST JSON files, purchase registers, and supplier details stay 100% on your computer.

---

## About the Author

Built by **Purav Kamboj** — Full-Stack Developer & B2B Product Builder specializing in custom ERPs, GST/Tally automation, and WhatsApp Cloud API systems.

Need automatic monthly GST reconciliation, Tally exports, or vendor follow-up bots built for your business?

- **Portfolio:** [https://puravkamboj.com](https://puravkamboj.com)
- **Live Tool:** [https://puravkamboj.com/tools/gstr2b-reconciler/](https://puravkamboj.com/tools/gstr2b-reconciler/)
- **LinkedIn:** [https://linkedin.com/in/puravkamboj](https://linkedin.com/in/puravkamboj)
- **Email:** [purav@puravkamboj.com](mailto:purav@puravkamboj.com)
- **GitHub:** [https://github.com/puravkamboj](https://github.com/puravkamboj)

## License

[MIT](./LICENSE) © 2027 Purav Kamboj
