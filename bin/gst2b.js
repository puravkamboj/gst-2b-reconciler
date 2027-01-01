#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import {
  reconcileGstr2b,
  reconciliationToCsv,
  validateGstin,
} from '../src/gst2bReconciler.js'

const USAGE = `
gst-2b-reconciler — Zero-dependency GSTR-2B vs. Purchase Register CLI

Usage:
  gst2b reconcile <gstr2b.json|csv> <purchase.csv> [--tolerance 1] [-o report.csv]
  gst2b check-gstin <GSTIN>

Options:
  --tolerance   Amount rounding tolerance in INR (default: 1)
  -o, --out     Write CSV report to file
  -h, --help    Show help
`.trim()

const args = process.argv.slice(2)
const cmd = args[0]

if (!cmd || cmd === '-h' || cmd === '--help') {
  console.log(USAGE)
  process.exit(cmd ? 0 : 1)
}

if (cmd === 'check-gstin') {
  const gstin = args[1]
  if (!gstin) {
    console.error('Missing GSTIN argument.')
    process.exit(1)
  }
  const res = validateGstin(gstin)
  console.log(
    res.valid
      ? `VALID: ${res.gstin} (State: ${res.state || 'Unknown'}, PAN: ${res.pan})`
      : `INVALID: ${res.gstin || '(empty)'} — ${res.reason}`
  )
  process.exit(res.valid ? 0 : 1)
}

if (cmd === 'reconcile') {
  const file2b = args[1]
  const fileBooks = args[2]
  if (!file2b || !fileBooks) {
    console.error(`Missing input files.\n\n${USAGE}`)
    process.exit(1)
  }
  let tolerance = 1
  let outPath = ''
  for (let i = 3; i < args.length; i += 1) {
    if (args[i] === '--tolerance') tolerance = Number(args[++i])
    else if (args[i] === '-o' || args[i] === '--out') outPath = args[++i]
  }

  const gstr2bText = fs.readFileSync(path.resolve(file2b), 'utf8')
  const booksCsv = fs.readFileSync(path.resolve(fileBooks), 'utf8')
  const res = reconcileGstr2b(gstr2bText, booksCsv, { tolerance })

  console.error(
    `2B Bills: ${res.summary.total2bInvoices} | Books Bills: ${res.summary.totalBooksInvoices} | Matched: ${res.summary.matchedCount} | Mismatch: ${res.summary.mismatchedCount} | In 2B Only: ${res.summary.missingInBooksCount} | Missing in 2B: ${res.summary.missingIn2bCount}`
  )
  console.error(
    `Safe ITC: Rs. ${res.summary.safeItc.toFixed(2)} | At-Risk ITC: Rs. ${res.summary.atRiskItc.toFixed(2)} | Unclaimed ITC: Rs. ${res.summary.unclaimedItc.toFixed(2)}`
  )
  for (const g of res.gstinIssues) {
    console.error(`WARN GSTIN (${g.source}): ${g.gstin} — ${g.reason}`)
  }

  const csv = reconciliationToCsv(res.rows)
  if (outPath) {
    fs.writeFileSync(path.resolve(outPath), csv, 'utf8')
    console.error(`Wrote ${outPath}`)
  } else {
    process.stdout.write(csv + '\n')
  }
  process.exit(0)
}

console.error(`Unknown command "${cmd}".\n\n${USAGE}`)
process.exit(1)
