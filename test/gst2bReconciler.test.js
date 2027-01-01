import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SAMPLE_GSTR2B_JSON,
  SAMPLE_PURCHASE_CSV,
  normalizeDateIso,
  normalizeInvoiceNo,
  parseCsv,
  parseGstr2b,
  parsePurchaseCsv,
  reconcileGstr2b,
  reconciliationToCsv,
  validateGstin,
} from '../src/gst2bReconciler.js'

test('validateGstin verifies Mod-36 checksum and extracts state & PAN', () => {
  const sample = parseGstr2b(SAMPLE_GSTR2B_JSON)
  const validGstin = sample.invoices[0].gstin
  const ok = validateGstin(validGstin)
  assert.equal(ok.valid, true)
  assert.equal(ok.state, 'Haryana')
  assert.equal(ok.pan.length, 10)

  // Corrupt the check digit
  const badChar = validGstin[14] === 'A' ? 'B' : 'A'
  const bad = validateGstin(validGstin.slice(0, 14) + badChar)
  assert.equal(bad.valid, false)
  assert.match(bad.reason, /Checksum mismatch/)

  assert.equal(validateGstin('INVALID').valid, false)
  assert.equal(validateGstin('').valid, false)
})

test('normalizeInvoiceNo collapses slashes, dashes, spaces, and leading zeros', () => {
  assert.equal(normalizeInvoiceNo('SGT/26-27/0101'), normalizeInvoiceNo('SGT-26-27-101'))
  assert.equal(normalizeInvoiceNo('00045'), '45')
  assert.equal(normalizeInvoiceNo('inv 004'), 'INV4')
})

test('normalizeDateIso parses Indian and ISO formats cleanly', () => {
  assert.equal(normalizeDateIso('10-12-2026'), '2026-12-10')
  assert.equal(normalizeDateIso('5/1/2027'), '2027-01-05')
  assert.equal(normalizeDateIso('30/12/26'), '2026-12-30')
  assert.equal(normalizeDateIso('28-Dec-2026'), '2026-12-28')
  assert.equal(normalizeDateIso('20261231'), '2026-12-31')
})

test('parseCsv handles quotes, commas, and BOM', () => {
  const { records } = parseCsv('\uFEFFSupplier,Total\n"Sharma, Bros.",12500.50')
  assert.equal(records.length, 1)
  assert.equal(records[0].supplier, 'Sharma, Bros.')
})

test('parseGstr2b handles official portal JSON and reports invalid JSON cleanly', () => {
  const ok = parseGstr2b(SAMPLE_GSTR2B_JSON)
  assert.equal(ok.errors.length, 0)
  assert.equal(ok.period, '122026')
  assert.equal(ok.invoices.length, 4)

  const bad = parseGstr2b('{ broken json')
  assert.equal(bad.invoices.length, 0)
  assert.equal(bad.errors.length, 1)
})

test('reconcileGstr2b classifies all 4 buckets and builds WhatsApp follow-ups', () => {
  const res = reconcileGstr2b(SAMPLE_GSTR2B_JSON, SAMPLE_PURCHASE_CSV, { tolerance: 1 })
  assert.equal(res.errors.length, 0)
  assert.equal(res.gstinIssues.length, 0)
  assert.equal(res.summary.total2bInvoices, 4)
  assert.equal(res.summary.totalBooksInvoices, 3)

  assert.equal(res.summary.matchedCount, 1)
  assert.equal(res.summary.mismatchedCount, 1)
  assert.equal(res.summary.missingInBooksCount, 2)
  assert.equal(res.summary.missingIn2bCount, 1)

  assert.equal(res.summary.safeItc, 500)
  assert.equal(res.summary.mismatchTaxDiff, 90) // 2700 vs 2610
  assert.equal(res.summary.unclaimedItc, 2160) // 900 + 1260
  assert.equal(res.summary.atRiskItc, 3600)

  assert.equal(res.vendorFollowUps.length, 1)
  assert.match(res.vendorFollowUps[0].message, /Western Agro Supplies/)
  assert.match(res.vendorFollowUps[0].message, /WAS-909/)
})

test('reconcileGstr2b supports fuzzy matching on invoice typo when same GSTIN + total', () => {
  const sample2b = parseGstr2b(SAMPLE_GSTR2B_JSON)
  const v1 = sample2b.invoices[0]
  const csv = `GSTIN,Supplier,Invoice No,Date,Taxable,IGST,CGST,SGST,Total
${v1.gstin},Shree Ganesh Traders,BILL-101,11-12-2026,10000,0,250,250,10500`
  const res = reconcileGstr2b(
    JSON.stringify({
      data: {
        rtnprd: '122026',
        docdata: {
          b2b: [
            {
              ctin: v1.gstin,
              trdnm: v1.supplier,
              inv: [{ inum: 'SGT/26-27/0101', dt: '10-12-2026', val: 10500, items: [{ item_det: { txval: 10000, cgst: 250, sgst: 250 } }] }],
            },
          ],
        },
      },
    }),
    csv
  )
  assert.equal(res.summary.matchedCount, 1)
  assert.equal(res.rows[0].matchRule, 'FUZZY')
})

test('reconciliationToCsv produces properly escaped CSV with all rows', () => {
  const res = reconcileGstr2b(SAMPLE_GSTR2B_JSON, SAMPLE_PURCHASE_CSV)
  const csv = reconciliationToCsv(res.rows)
  const parsed = parseCsv(csv)
  assert.equal(parsed.records.length, res.rows.length)
  assert.ok(csv.includes('MATCHED'))
  assert.ok(csv.includes('MISMATCH'))
  assert.ok(csv.includes('MISSING_IN_BOOKS'))
  assert.ok(csv.includes('MISSING_IN_2B'))
})

test('parsePurchaseCsv accepts simplified headers and flags invalid GSTINs', () => {
  const csv = `Vendor GSTIN,Party,Bill No,Bill Date,Taxable Value,IGST
06ABCDE1234F1Z0,Bad GSTIN Vendor,B-1,10-12-2026,1000,180`
  const res = reconcileGstr2b(SAMPLE_GSTR2B_JSON, csv)
  assert.equal(res.gstinIssues.length, 1)
  assert.equal(res.gstinIssues[0].source, 'BOOKS')
})

test('normalizeDateIso rejects impossible calendar dates and parseGstr2b flags cdnr notes', () => {
  assert.equal(normalizeDateIso('2026-02-30'), '')
  assert.equal(normalizeDateIso('31-04-2026'), '')
  const withCdnr = parseGstr2b(
    JSON.stringify({
      data: {
        rtnprd: '122026',
        docdata: { b2b: [], cdnr: [{ ctin: '06ABCDE1234F1Z5', nt: [{ ntnum: 'CN-1' }] }] },
      },
    })
  )
  assert.equal(withCdnr.creditNoteCount, 1)
  assert.ok(withCdnr.warnings.some((w) => /Credit\/Debit Note/i.test(w)))
})
