// Zero-dependency GSTR-2B vs. Purchase Register Reconciler Engine.
// Works identically in browsers (React/Vite) and Node.js (CLI / library / tests).
// Runs 100% locally — confidential GST/invoice data is never uploaded.

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const GSTIN_FORMAT_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/

export const STATE_CODES = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100
}

function parseNumber(val) {
  const cleaned = String(val ?? '')
    .replace(/[₹$,\s]/g, '')
    .replace(/^(INR|Rs\.?)/i, '')
  const n = Number(cleaned)
  return Number.isNaN(n) ? 0 : round2(n)
}

/**
 * Validates an Indian 15-character GSTIN including the official Mod-36 checksum digit.
 */
export function validateGstin(raw) {
  const gstin = String(raw ?? '').trim().toUpperCase()
  if (!gstin) return { valid: false, reason: 'Empty GSTIN', gstin: '', state: '', pan: '' }
  if (!GSTIN_FORMAT_REGEX.test(gstin)) {
    return { valid: false, reason: 'Invalid 15-character GSTIN format', gstin, state: '', pan: '' }
  }
  const stateCode = gstin.slice(0, 2)
  const state = STATE_CODES[stateCode] || ''
  const pan = gstin.slice(2, 12)

  // Official Mod-36 check digit calculation
  let sum = 0
  for (let i = 0; i < 14; i += 1) {
    const codePoint = GSTIN_CHARS.indexOf(gstin[i])
    if (codePoint === -1) {
      return { valid: false, reason: 'Invalid character in GSTIN', gstin, state, pan }
    }
    const factor = i % 2 === 0 ? 1 : 2
    const product = codePoint * factor
    sum += Math.floor(product / 36) + (product % 36)
  }
  const checkCodePoint = (36 - (sum % 36)) % 36
  const expected = GSTIN_CHARS[checkCodePoint]
  if (gstin[14] !== expected) {
    return {
      valid: false,
      reason: `Checksum mismatch (expected "${expected}", got "${gstin[14]}")`,
      gstin,
      state,
      pan,
    }
  }
  return { valid: true, reason: '', gstin, state, pan }
}

/**
 * Normalizes invoice numbers for reliable matching:
 * "INV/26-27/004" -> "INV26274", "000104" -> "104"
 */
export function normalizeInvoiceNo(raw) {
  const parts = String(raw ?? '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^\d+$/.test(part)) return part.replace(/^0+/, '') || '0'
      return part.replace(/([A-Z])0+(\d+)/g, '$1$2')
    })
  return parts.join('')
}

function invoiceSuffixKey(raw) {
  const digits = String(raw ?? '').match(/\d+/g)
  if (!digits) return ''
  const last = digits[digits.length - 1].replace(/^0+/, '') || '0'
  return last
}

const MONTH_MAP = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}

function isValidIsoDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const y = Number(iso.slice(0, 4))
  const m = Number(iso.slice(5, 7))
  const d = Number(iso.slice(8, 10))
  if (y < 1980 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function normalizeDateIso(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return isValidIsoDate(s) ? s : ''

  // YYYYMMDD
  let m = s.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (m) {
    const out = `${m[1]}-${m[2]}-${m[3]}`
    return isValidIsoDate(out) ? out : ''
  }

  // YYYY/MM/DD
  m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)
  if (m) {
    const out = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
    return isValidIsoDate(out) ? out : ''
  }

  // DD-MM-YYYY / DD/MM/YYYY / DD.MM.YYYY
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)
  if (m) {
    const out = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
    return isValidIsoDate(out) ? out : ''
  }

  // DD-MM-YY / DD/MM/YY
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/)
  if (m) {
    const yr = Number(m[3]) >= 80 ? `19${m[3]}` : `20${m[3]}`
    const out = `${yr}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
    return isValidIsoDate(out) ? out : ''
  }

  // DD-MMM-YYYY
  m = s.match(/^(\d{1,2})[-/\s]([A-Za-z]{3,9})[-/\s](\d{2,4})$/)
  if (m) {
    const mon = MONTH_MAP[m[2].slice(0, 3).toLowerCase()]
    if (mon) {
      const yr = m[3].length === 2 ? `20${m[3]}` : m[3]
      const out = `${yr}-${String(mon).padStart(2, '0')}-${m[1].padStart(2, '0')}`
      return isValidIsoDate(out) ? out : ''
    }
  }
  return ''
}

function daysBetween(isoA, isoB) {
  if (!isoA || !isoB) return null
  const a = Date.parse(`${isoA}T00:00:00Z`)
  const b = Date.parse(`${isoB}T00:00:00Z`)
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.abs(Math.round((a - b) / 86400000))
}

// ── RFC 4180 CSV Parser ───────────────────────────────────────────────────────

export function parseCsv(text) {
  const input = String(text ?? '').replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    const next = input[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field.trim())
      field = ''
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      field = ''
      i += 1
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  row.push(field.trim())
  if (row.some((c) => c !== '')) rows.push(row)

  if (rows.length === 0) return { headers: [], records: [] }
  const headers = rows[0].map((h) => h.trim())
  const records = rows.slice(1).map((r) => {
    const obj = {}
    headers.forEach((h, idx) => {
      obj[h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')] = r[idx] ?? ''
    })
    return obj
  })
  return { headers, records }
}

function pick(record, keys) {
  for (const k of keys) {
    if (record[k] !== undefined && String(record[k]).trim() !== '') {
      return String(record[k]).trim()
    }
  }
  return ''
}

function normalizeInvoiceRecord(raw) {
  const gstin = String(raw.gstin || '').trim().toUpperCase()
  const taxable = round2(raw.taxable)
  const igst = round2(raw.igst)
  const cgst = round2(raw.cgst)
  const sgst = round2(raw.sgst)
  const cess = round2(raw.cess)
  const tax = round2(igst + cgst + sgst + cess)
  const total = raw.total > 0 ? round2(raw.total) : round2(taxable + tax)
  return {
    source: raw.source,
    gstin,
    gstinValid: gstin ? validateGstin(gstin) : { valid: false, reason: 'Missing GSTIN' },
    supplier: String(raw.supplier || gstin || 'Unknown Supplier').trim(),
    invoiceNo: String(raw.invoiceNo || '').trim(),
    normInvNo: normalizeInvoiceNo(raw.invoiceNo),
    suffixKey: invoiceSuffixKey(raw.invoiceNo),
    date: normalizeDateIso(raw.date),
    taxable,
    igst,
    cgst,
    sgst,
    cess,
    tax,
    total,
    reverseCharge: Boolean(raw.reverseCharge),
    itcAvail: raw.itcAvail ?? 'Y',
  }
}

// ── Parsers: Official GSTR-2B JSON & Purchase Register CSV ────────────────────

export function parseGstr2b(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return { period: '', recipientGstin: '', invoices: [], errors: [] }

  // Support CSV export of GSTR-2B too
  if (!raw.startsWith('{') && !raw.startsWith('[')) {
    const csvRes = parsePurchaseCsv(raw, '2B')
    return { period: '', recipientGstin: '', invoices: csvRes.invoices, errors: csvRes.errors }
  }

  let json
  try {
    json = JSON.parse(raw)
  } catch (err) {
    return {
      period: '',
      recipientGstin: '',
      invoices: [],
      errors: [`Invalid JSON syntax: ${err.message}`],
    }
  }

  const root = json.data || json
  const recipientGstin = String(root.gstin || '').trim().toUpperCase()
  const period = String(root.rtnprd || root.fp || '').trim()
  const b2bList = root.docdata?.b2b || root.b2b || []
  const cdnrList = root.docdata?.cdnr || root.cdnr || []
  const creditNoteCount = Array.isArray(cdnrList)
    ? cdnrList.reduce((acc, v) => acc + (Array.isArray(v.nt) ? v.nt.length : 0), 0)
    : 0
  const warnings = []
  if (creditNoteCount > 0) {
    warnings.push(
      `Detected ${creditNoteCount} Credit/Debit Note(s) in "cdnr" — note adjustments are not auto-netted into B2B invoice matching; review them separately before filing GSTR-3B.`
    )
  }
  const invoices = []

  if (Array.isArray(b2bList) && b2bList.length > 0) {
    for (const vendor of b2bList) {
      const gstin = String(vendor.ctin || vendor.gstin || '').trim().toUpperCase()
      const supplier = String(vendor.trdnm || vendor.tradeName || vendor.supplier || gstin).trim()
      const invArr = vendor.inv || vendor.invoices || []
      for (const inv of invArr) {
        let taxable = 0
        let igst = 0
        let cgst = 0
        let sgst = 0
        let cess = 0
        if (Array.isArray(inv.items) && inv.items.length > 0) {
          for (const it of inv.items) {
            const det = it.item_det || it.itm_det || it
            taxable += parseNumber(det.txval)
            igst += parseNumber(det.igst ?? det.iamt)
            cgst += parseNumber(det.cgst ?? det.camt)
            sgst += parseNumber(det.sgst ?? det.samt)
            cess += parseNumber(det.cess ?? det.csamt)
          }
        } else {
          taxable = parseNumber(inv.txval ?? inv.taxable)
          igst = parseNumber(inv.igst ?? inv.iamt)
          cgst = parseNumber(inv.cgst ?? inv.camt)
          sgst = parseNumber(inv.sgst ?? inv.samt)
          cess = parseNumber(inv.cess ?? inv.csamt)
        }
        invoices.push(
          normalizeInvoiceRecord({
            source: '2B',
            gstin,
            supplier,
            invoiceNo: inv.inum || inv.invoiceNo || inv.invoice_no,
            date: inv.dt || inv.idt || inv.date,
            taxable,
            igst,
            cgst,
            sgst,
            cess,
            total: parseNumber(inv.val ?? inv.total),
            reverseCharge: String(inv.rev || '').toUpperCase() === 'Y',
            itcAvail: String(inv.itcavl || inv.itcAvail || 'Y').toUpperCase(),
          })
        )
      }
    }
  } else if (Array.isArray(root)) {
    // Simplified flat array of invoices
    for (const row of root) {
      invoices.push(
        normalizeInvoiceRecord({
          source: '2B',
          gstin: row.gstin || row.ctin,
          supplier: row.supplier || row.trdnm,
          invoiceNo: row.invoiceNo || row.invoice_no || row.inum,
          date: row.date || row.dt,
          taxable: parseNumber(row.taxable ?? row.txval),
          igst: parseNumber(row.igst),
          cgst: parseNumber(row.cgst),
          sgst: parseNumber(row.sgst),
          cess: parseNumber(row.cess),
          total: parseNumber(row.total ?? row.val),
        })
      )
    }
  } else if (creditNoteCount === 0) {
    return {
      period,
      recipientGstin,
      invoices: [],
      creditNoteCount,
      warnings,
      errors: [
        'Could not find B2B invoice list (expected data.docdata.b2b from GST Portal JSON, or a CSV file).',
      ],
    }
  }

  return { period, recipientGstin, invoices, creditNoteCount, warnings, errors: [] }
}

export function parsePurchaseCsv(csvText, source = 'BOOKS') {
  const { records } = parseCsv(csvText)
  if (records.length === 0) {
    return { invoices: [], errors: ['No rows found in CSV.'] }
  }
  const errors = []
  const invoices = []

  records.forEach((rec, idx) => {
    const gstin = pick(rec, ['gstin', 'vendor_gstin', 'supplier_gstin', 'party_gstin', 'ctin'])
    const supplier = pick(rec, ['supplier', 'supplier_name', 'vendor', 'vendor_name', 'party', 'party_name', 'trade_name'])
    const invoiceNo = pick(rec, ['invoice_no', 'inv_no', 'bill_no', 'voucher_no', 'supplier_invoice_no', 'inum', 'ref_no'])
    const date = pick(rec, ['date', 'invoice_date', 'bill_date', 'voucher_date', 'dt'])
    const taxable = parseNumber(pick(rec, ['taxable', 'taxable_value', 'taxable_amount', 'txval', 'base_amount', 'subtotal']))
    const igst = parseNumber(pick(rec, ['igst', 'igst_amount', 'iamt']))
    const cgst = parseNumber(pick(rec, ['cgst', 'cgst_amount', 'camt']))
    const sgst = parseNumber(pick(rec, ['sgst', 'sgst_amount', 'samt']))
    const cess = parseNumber(pick(rec, ['cess', 'cess_amount', 'csamt']))
    const total = parseNumber(pick(rec, ['total', 'invoice_value', 'total_value', 'grand_total', 'amount', 'val']))

    if (!invoiceNo && !gstin) {
      errors.push(`Row ${idx + 2}: Skipped — missing both GSTIN and Invoice No.`)
      return
    }
    invoices.push(
      normalizeInvoiceRecord({
        source,
        gstin,
        supplier,
        invoiceNo,
        date,
        taxable,
        igst,
        cgst,
        sgst,
        cess,
        total,
      })
    )
  })

  return { invoices, errors }
}

// ── Reconciliation Engine ─────────────────────────────────────────────────────

export function reconcileGstr2b(gstr2bInput, booksCsv, options = {}) {
  const tolerance = Number(options.tolerance ?? 1)
  const dateToleranceDays = Number(options.dateToleranceDays ?? 5)

  const parsed2b = parseGstr2b(gstr2bInput)
  const parsedBooks = String(booksCsv ?? '').trim()
    ? parsePurchaseCsv(booksCsv, 'BOOKS')
    : { invoices: [], errors: [] }

  const errors = [...parsed2b.errors, ...(parsed2b.warnings || []), ...parsedBooks.errors]
  const usedBooks = new Set()
  const rows = []
  const gstinIssues = []

  // Audit GSTIN checksums across both inputs
  const seenGstinCheck = new Set()
  for (const inv of [...parsed2b.invoices, ...parsedBooks.invoices]) {
    if (inv.gstin && !inv.gstinValid.valid && !seenGstinCheck.has(`${inv.source}:${inv.gstin}`)) {
      seenGstinCheck.add(`${inv.source}:${inv.gstin}`)
      gstinIssues.push({
        source: inv.source,
        gstin: inv.gstin,
        supplier: inv.supplier,
        reason: inv.gstinValid.reason,
      })
    }
  }

  const comparePair = (b2, bk, matchRule) => {
    const taxableDiff = round2(b2.taxable - bk.taxable)
    const taxDiff = round2(b2.tax - bk.tax)
    const totalDiff = round2(b2.total - bk.total)
    const dateGap = daysBetween(b2.date, bk.date)

    const amountsOk =
      Math.abs(taxDiff) <= tolerance &&
      Math.abs(totalDiff) <= tolerance

    const reasons = []
    if (Math.abs(taxableDiff) > tolerance) reasons.push(`Taxable diff ₹${taxableDiff.toFixed(2)}`)
    if (Math.abs(taxDiff) > tolerance) reasons.push(`Tax diff ₹${taxDiff.toFixed(2)}`)
    if (Math.abs(totalDiff) > tolerance && Math.abs(taxDiff) <= tolerance) {
      reasons.push(`Total diff ₹${totalDiff.toFixed(2)}`)
    }
    if (dateGap !== null && dateGap > dateToleranceDays) {
      reasons.push(`Date differs by ${dateGap} days`)
    }

    const isMatched = amountsOk
    return {
      status: isMatched ? 'MATCHED' : 'MISMATCH',
      matchRule,
      gstin: b2.gstin || bk.gstin,
      supplier: b2.supplier || bk.supplier,
      inv2b: b2.invoiceNo,
      invBooks: bk.invoiceNo,
      date2b: b2.date,
      dateBooks: bk.date,
      taxable2b: b2.taxable,
      taxableBooks: bk.taxable,
      tax2b: b2.tax,
      taxBooks: bk.tax,
      total2b: b2.total,
      totalBooks: bk.total,
      taxDiff,
      totalDiff,
      reason: isMatched
        ? matchRule === 'FUZZY'
          ? 'Invoice format differed slightly (matched by GSTIN + amount)'
          : reasons.length > 0
            ? reasons.join('; ')
            : 'Exact match — safe to claim ITC'
        : reasons.join('; '),
      action: isMatched
        ? 'Claim ITC in GSTR-3B'
        : 'Verify vendor invoice before claiming ITC',
    }
  }

  // Pass 1: Exact normalized match (GSTIN + normalized invoice number)
  const unmatched2b = []
  for (const b2 of parsed2b.invoices) {
    const idx = parsedBooks.invoices.findIndex(
      (bk, i) =>
        !usedBooks.has(i) &&
        b2.gstin &&
        bk.gstin === b2.gstin &&
        b2.normInvNo &&
        bk.normInvNo === b2.normInvNo
    )
    if (idx !== -1) {
      usedBooks.add(idx)
      rows.push(comparePair(b2, parsedBooks.invoices[idx], 'EXACT'))
    } else {
      unmatched2b.push(b2)
    }
  }

  // Pass 2: Fuzzy match (same GSTIN + same numeric suffix OR same total within tolerance & close date)
  for (const b2 of unmatched2b) {
    const idx = parsedBooks.invoices.findIndex((bk, i) => {
      if (usedBooks.has(i) || !b2.gstin || bk.gstin !== b2.gstin) return false
      const sameSuffix = b2.suffixKey && bk.suffixKey === b2.suffixKey
      const sameTotal = Math.abs(b2.total - bk.total) <= tolerance
      const dateGap = daysBetween(b2.date, bk.date)
      const closeDate = dateGap === null || dateGap <= 15
      return (sameSuffix && closeDate) || (sameTotal && closeDate)
    })
    if (idx !== -1) {
      usedBooks.add(idx)
      rows.push(comparePair(b2, parsedBooks.invoices[idx], 'FUZZY'))
    } else {
      rows.push({
        status: 'MISSING_IN_BOOKS',
        matchRule: 'NONE',
        gstin: b2.gstin,
        supplier: b2.supplier,
        inv2b: b2.invoiceNo,
        invBooks: '—',
        date2b: b2.date,
        dateBooks: '—',
        taxable2b: b2.taxable,
        taxableBooks: 0,
        tax2b: b2.tax,
        taxBooks: 0,
        total2b: b2.total,
        totalBooks: 0,
        taxDiff: b2.tax,
        totalDiff: b2.total,
        reason: 'Present in GSTR-2B, missing in your Tally/Excel purchase register',
        action: 'Record this purchase bill in Tally to claim ITC',
      })
    }
  }

  // Pass 3: Remaining Books invoices -> Missing in GSTR-2B (hold ITC!)
  parsedBooks.invoices.forEach((bk, i) => {
    if (usedBooks.has(i)) return
    rows.push({
      status: 'MISSING_IN_2B',
      matchRule: 'NONE',
      gstin: bk.gstin,
      supplier: bk.supplier,
      inv2b: '—',
      invBooks: bk.invoiceNo,
      date2b: '—',
      dateBooks: bk.date,
      taxable2b: 0,
      taxableBooks: bk.taxable,
      tax2b: 0,
      taxBooks: bk.tax,
      total2b: 0,
      totalBooks: bk.total,
      taxDiff: round2(-bk.tax),
      totalDiff: round2(-bk.total),
      reason: 'Recorded in your books, NOT filed by supplier in GSTR-2B yet',
      action: 'Hold ITC & ask supplier to file GSTR-1',
    })
  })

  // Summary metrics
  const sum = (arr, fn) => round2(arr.reduce((acc, r) => acc + fn(r), 0))
  const matched = rows.filter((r) => r.status === 'MATCHED')
  const mismatched = rows.filter((r) => r.status === 'MISMATCH')
  const missingInBooks = rows.filter((r) => r.status === 'MISSING_IN_BOOKS')
  const missingIn2b = rows.filter((r) => r.status === 'MISSING_IN_2B')

  const summary = {
    period: parsed2b.period,
    recipientGstin: parsed2b.recipientGstin,
    total2bInvoices: parsed2b.invoices.length,
    totalBooksInvoices: parsedBooks.invoices.length,
    matchedCount: matched.length,
    mismatchedCount: mismatched.length,
    missingInBooksCount: missingInBooks.length,
    missingIn2bCount: missingIn2b.length,
    itcIn2b: sum(parsed2b.invoices, (r) => r.tax),
    itcInBooks: sum(parsedBooks.invoices, (r) => r.tax),
    safeItc: sum(matched, (r) => r.tax2b),
    atRiskItc: sum(missingIn2b, (r) => r.taxBooks),
    unclaimedItc: sum(missingInBooks, (r) => r.tax2b),
    mismatchTaxDiff: sum(mismatched, (r) => Math.abs(r.taxDiff)),
  }

  // Group Missing-in-2B follow-ups by supplier for WhatsApp reminders
  const followUpMap = new Map()
  for (const r of missingIn2b) {
    const key = r.gstin || r.supplier
    if (!followUpMap.has(key)) {
      followUpMap.set(key, {
        supplier: r.supplier,
        gstin: r.gstin,
        invoices: [],
        totalTax: 0,
      })
    }
    const entry = followUpMap.get(key)
    entry.invoices.push({
      invoiceNo: r.invBooks,
      date: r.dateBooks,
      total: r.totalBooks,
      tax: r.taxBooks,
    })
    entry.totalTax = round2(entry.totalTax + r.taxBooks)
  }

  const vendorFollowUps = [...followUpMap.values()].map((v) => {
    const listText = v.invoices
      .map((inv) => `- Inv ${inv.invoiceNo}${inv.date ? ` (${inv.date})` : ''}: Rs. ${inv.total.toFixed(2)} (GST: Rs. ${inv.tax.toFixed(2)})`)
      .join('\n')
    const message = `Hi ${v.supplier},\n\nWhile reconciling our GSTR-2B${summary.period ? ` for ${summary.period}` : ''}, the following invoice(s) are not yet reflecting:\n${listText}\n\nKindly file/amend these in GSTR-1 so we can claim GST input tax credit (Rs. ${v.totalTax.toFixed(2)}). Thank you!`
    return { ...v, message }
  })

  return { summary, rows, gstinIssues, vendorFollowUps, errors }
}

// ── CSV Report Exporter ───────────────────────────────────────────────────────

function csvCell(val) {
  const s = String(val ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function reconciliationToCsv(rows) {
  const header = [
    'Status',
    'Match Rule',
    'GSTIN',
    'Supplier',
    '2B Invoice No',
    'Books Invoice No',
    '2B Date',
    'Books Date',
    '2B Taxable',
    'Books Taxable',
    '2B Tax',
    'Books Tax',
    '2B Total',
    'Books Total',
    'Tax Diff',
    'Reason',
    'Action Required',
  ]
  const lines = [header.join(',')]
  for (const r of rows || []) {
    lines.push(
      [
        r.status,
        r.matchRule,
        r.gstin,
        r.supplier,
        r.inv2b,
        r.invBooks,
        r.date2b,
        r.dateBooks,
        r.taxable2b.toFixed(2),
        r.taxableBooks.toFixed(2),
        r.tax2b.toFixed(2),
        r.taxBooks.toFixed(2),
        r.total2b.toFixed(2),
        r.totalBooks.toFixed(2),
        r.taxDiff.toFixed(2),
        r.reason,
        r.action,
      ]
        .map(csvCell)
        .join(',')
    )
  }
  return lines.join('\n')
}

// ── Sample Fictional Data (valid GSTIN checksums generated below) ─────────────

function makeDemoGstin(prefix14) {
  let sum = 0
  for (let i = 0; i < 14; i += 1) {
    const cp = GSTIN_CHARS.indexOf(prefix14[i])
    const prod = cp * (i % 2 === 0 ? 1 : 2)
    sum += Math.floor(prod / 36) + (prod % 36)
  }
  return prefix14 + GSTIN_CHARS[(36 - (sum % 36)) % 36]
}

const DEMO_VENDOR_1 = makeDemoGstin('06ABCDE1234F1Z')
const DEMO_VENDOR_2 = makeDemoGstin('07PQRST5678G1Z')
const DEMO_VENDOR_3 = makeDemoGstin('03LMNOP9012H1Z')
const DEMO_VENDOR_4 = makeDemoGstin('27UVWXY3456K1Z')

export const SAMPLE_GSTR2B_JSON = JSON.stringify(
  {
    data: {
      gstin: makeDemoGstin('06AAACS1111A1Z'),
      rtnprd: '122026',
      docdata: {
        b2b: [
          {
            ctin: DEMO_VENDOR_1,
            trdnm: 'Shree Ganesh Traders',
            inv: [
              {
                inum: 'SGT/26-27/0101',
                dt: '10-12-2026',
                val: 10500,
                itcavl: 'Y',
                rev: 'N',
                items: [{ item_det: { txval: 10000, igst: 0, cgst: 250, sgst: 250, cess: 0 } }],
              },
              {
                inum: 'SGT/26-27/0108',
                dt: '18-12-2026',
                val: 5900,
                itcavl: 'Y',
                rev: 'N',
                items: [{ item_det: { txval: 5000, igst: 0, cgst: 450, sgst: 450, cess: 0 } }],
              },
            ],
          },
          {
            ctin: DEMO_VENDOR_2,
            trdnm: 'Capital Packaging House',
            inv: [
              {
                inum: 'CPH-442',
                dt: '14-12-2026',
                val: 17700,
                itcavl: 'Y',
                rev: 'N',
                items: [{ item_det: { txval: 15000, igst: 2700, cgst: 0, sgst: 0, cess: 0 } }],
              },
            ],
          },
          {
            ctin: DEMO_VENDOR_3,
            trdnm: 'Northern Logistics Co',
            inv: [
              {
                inum: 'NL/2026/089',
                dt: '22-12-2026',
                val: 8260,
                itcavl: 'Y',
                rev: 'N',
                items: [{ item_det: { txval: 7000, igst: 1260, cgst: 0, sgst: 0, cess: 0 } }],
              },
            ],
          },
        ],
      },
    },
  },
  null,
  2
)

export const SAMPLE_PURCHASE_CSV = `GSTIN,Supplier Name,Invoice No,Date,Taxable Value,IGST,CGST,SGST,Total
${DEMO_VENDOR_1},Shree Ganesh Traders,SGT/26-27/101,10-12-2026,10000,0,250,250,10500
${DEMO_VENDOR_2},Capital Packaging House,CPH-442,14-12-2026,14500,2610,0,0,17110
${DEMO_VENDOR_4},Western Agro Supplies,WAS-909,20-12-2026,20000,3600,0,0,23600`
