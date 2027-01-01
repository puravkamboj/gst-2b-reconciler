# GSTR-2B vs. Purchase Register Reconciler

[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-emerald.svg)](#)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18-blue.svg)](#)

**Zero-dependency JavaScript engine & CLI to reconcile Indian GST Portal `GSTR-2B` JSON against Tally/Excel Purchase Register CSVs — 100% locally with zero uploads.**

> **Live browser UI (100% private, zero server uploads):**  
> **https://puravkamboj.com/tools/gstr2b-reconciler/**

---

## Why This Exists

Every month before GSTR-3B filing, accountants and SMBs match their supplier invoices against GSTR-2B — and hate uploading confidential purchase data to third-party SaaS tools.

This engine runs completely offline inside Node.js or any browser and catches:
- Exact normalized matches (`SGT/26-27/0101` == `SGT-26-27-101`)
- Fuzzy invoice matches (same GSTIN + total/suffix when a clerk mistypes a bill prefix)
- Amount / tax / date mismatches beyond your rounding tolerance (`₹1`–`₹10`)
- Unclaimed ITC (**In 2B Only — Missing in Tally**)
- At-risk ITC (**In Books Only — Hold ITC, supplier hasn't filed GSTR-1**)
- Invalid 15-character **GSTIN Mod-36 check digits**

And automatically drafts polite **WhatsApp vendor follow-up messages** grouped per supplier!

---

## CLI Usage (Node.js ≥ 18)

```bash
# Reconcile GSTR-2B JSON against Purchase Register CSV
node ./bin/gst2b.js reconcile examples/sample-gstr2b.json examples/sample-purchases.csv --tolerance 1 -o report.csv

# Validate a single GSTIN including official Mod-36 check digit
node ./bin/gst2b.js check-gstin 06ABCDE1234F1Z5
```

## Library Usage

```js
import { reconcileGstr2b, reconciliationToCsv, validateGstin } from './src/gst2bReconciler.js'

const result = reconcileGstr2b(gstr2bJsonString, purchaseCsvString, { tolerance: 1 })
console.log(result.summary)
console.log(result.vendorFollowUps)

const csvReport = reconciliationToCsv(result.rows)
```

## Tests

```bash
npm test
```

## Privacy

Zero dependencies, zero network requests. All GST JSON, purchase CSVs, and GSTIN checks run strictly locally.

## Author

Built by **Purav Kamboj** — [puravkamboj.com](https://puravkamboj.com) · [@puravkamboj](https://github.com/puravkamboj)

## License

[MIT](./LICENSE) © 2027 Purav Kamboj
