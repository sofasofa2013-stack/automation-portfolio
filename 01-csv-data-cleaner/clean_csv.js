#!/usr/bin/env node
'use strict';

/**
 * CSV Order & CRM Data Cleaner (Zero-Dependency Node.js CLI)
 *
 * Features:
 * - RFC-4180 CSV parser/writer (handles quoted fields with commas/newlines)
 * - Removes exact and order_id duplicates (tracks counts)
 * - Standardizes mixed date formats (US/EU/ISO/Month-name) to ISO-8601 (YYYY-MM-DD)
 * - Normalizes whitespace, casing, country codes, phone numbers, and order statuses
 * - Splits mixed currency strings into numeric amount (2 decimals) + ISO currency code
 * - Quarantines invalid rows (bad email, unparseable date, negative/missing amount)
 *   into a separate CSV with explicit rejection_reason instead of silently dropping data
 */

const fs = require('fs');
const path = require('path');

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const COUNTRY_MAP = {
  germany: 'DE', de: 'DE',
  france: 'FR', fr: 'FR',
  italy: 'IT', it: 'IT',
  sweden: 'SE', se: 'SE',
  czechia: 'CZ', 'czech republic': 'CZ', cz: 'CZ',
  netherlands: 'NL', nl: 'NL',
  poland: 'PL', pl: 'PL',
  usa: 'US', 'united states': 'US', us: 'US',
  norway: 'NO', no: 'NO',
  denmark: 'DK', dk: 'DK',
  croatia: 'HR', hr: 'HR',
  portugal: 'PT', pt: 'PT',
  ireland: 'IE', ie: 'IE',
  austria: 'AT', at: 'AT',
  finland: 'FI', fi: 'FI',
  spain: 'ES', es: 'ES',
};

const VALID_STATUSES = new Set(['paid', 'pending', 'shipped', 'refunded']);

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function writeCsv(filePath, headers, records) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const rec of records) {
    lines.push(headers.map((h) => escapeCsvCell(rec[h])).join(','));
  }
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function isValidYmd(year, month, day) {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function normalizeDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m.map(Number);
    return isValidYmd(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }

  // DD-MM-YYYY or DD.MM.YYYY or MM/DD/YYYY
  m = s.match(/^(\d{1,2})([-.\/])(\d{1,2})\2(\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const sep = m[2];
    const b = Number(m[3]);
    const y = Number(m[4]);
    let mo, d;
    if (sep === '/') {
      // Slash with 4-digit year at end: default MM/DD/YYYY unless first > 12
      if (a > 12) {
        d = a; mo = b;
      } else {
        mo = a; d = b;
      }
    } else {
      // Dash or dot with 4-digit year at end: EU DD-MM-YYYY / DD.MM.YYYY
      if (b > 12) {
        mo = a; d = b;
      } else {
        d = a; mo = b;
      }
    }
    return isValidYmd(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }

  // "Feb 16 2026" or "Feb 16, 2026"
  m = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) {
    const mo = MONTHS[m[1].toLowerCase()];
    const d = Number(m[2]);
    const y = Number(m[3]);
    return mo && isValidYmd(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }

  return null;
}

function normalizeName(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((part) =>
      part
        .split("'")
        .map((sub) => (sub ? sub[0].toUpperCase() + sub.slice(1).toLowerCase() : ''))
        .join("'")
    )
    .join(' ');
}

function normalizeEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  const valid = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email);
  return valid ? email : null;
}

function normalizePhone(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  let cleaned = s.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }
  if (!cleaned.startsWith('+') && cleaned.length === 10) {
    cleaned = '+1' + cleaned;
  }
  return cleaned;
}

function normalizeCountry(raw) {
  const key = String(raw || '').trim().toLowerCase();
  return COUNTRY_MAP[key] || key.toUpperCase();
}

function normalizeAmount(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;

  let currency = 'USD';
  if (s.includes('€') || /\bEUR\b/i.test(s)) currency = 'EUR';
  else if (s.includes('$') || /\bUSD\b/i.test(s)) currency = 'USD';
  else if (s.includes('£') || /\bGBP\b/i.test(s)) currency = 'GBP';

  let numStr = s.replace(/[€$£]|USD|EUR|GBP/gi, '').replace(/\s+/g, '').trim();
  if (!/^-?[\d.,]+$/.test(numStr)) return null;

  const hasComma = numStr.includes(',');
  const hasDot = numStr.includes('.');

  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator
    if (numStr.lastIndexOf(',') > numStr.lastIndexOf('.')) {
      numStr = numStr.replace(/\./g, '').replace(',', '.');
    } else {
      numStr = numStr.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = numStr.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      numStr = parts[0] + '.' + parts[1];
    } else {
      numStr = numStr.replace(/,/g, '');
    }
  }

  const value = Number(numStr);
  if (!Number.isFinite(value) || value < 0) return null;

  return {
    amount: value.toFixed(2),
    currency,
  };
}

function parseArgs(argv) {
  const hasSubfolders = fs.existsSync(path.join(__dirname, 'sample_input', 'messy_orders.csv'));
  const args = {
    input: hasSubfolders
      ? path.join(__dirname, 'sample_input', 'messy_orders.csv')
      : path.join(__dirname, 'messy_orders.csv'),
    output: hasSubfolders
      ? path.join(__dirname, 'sample_output', 'cleaned_orders.csv')
      : path.join(__dirname, 'cleaned_orders.csv'),
    quarantine: hasSubfolders
      ? path.join(__dirname, 'sample_output', 'quarantine_rows.csv')
      : path.join(__dirname, 'quarantine_rows.csv'),
    report: hasSubfolders
      ? path.join(__dirname, 'sample_output', 'cleaning_report.md')
      : path.join(__dirname, 'cleaning_report.md'),
  };
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    const val = argv[i + 1];
    if (key === '--input' && val) { args.input = val; i++; }
    else if (key === '--output' && val) { args.output = val; i++; }
    else if (key === '--quarantine' && val) { args.quarantine = val; i++; }
    else if (key === '--report' && val) { args.report = val; i++; }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  const rawText = fs.readFileSync(args.input, 'utf8');
  const rows = parseCsv(rawText);
  if (rows.length < 2) {
    throw new Error('Input CSV must contain a header row and at least one data row.');
  }

  const rawHeaders = rows[0].map((h) => h.trim());
  const dataRows = rows.slice(1);

  const stats = {
    totalInputRows: dataRows.length,
    cleanedRows: 0,
    duplicatesRemoved: 0,
    quarantinedRows: 0,
    reasons: {},
  };

  const seenOrderIds = new Set();
  const cleaned = [];
  const quarantined = [];

  for (let idx = 0; idx < dataRows.length; idx++) {
    const rowObj = {};
    rawHeaders.forEach((h, i) => {
      rowObj[h] = (dataRows[idx][i] ?? '').trim();
    });

    const orderId = rowObj.order_id.toUpperCase();
    if (seenOrderIds.has(orderId)) {
      stats.duplicatesRemoved++;
      continue;
    }

    const errors = [];
    const isoDate = normalizeDate(rowObj.order_date);
    if (!isoDate) errors.push('invalid_date');

    const email = normalizeEmail(rowObj.email);
    if (!email) errors.push('invalid_email');

    const money = normalizeAmount(rowObj.amount);
    if (!money) errors.push('invalid_or_negative_amount');

    const status = rowObj.status.toLowerCase();
    if (!VALID_STATUSES.has(status)) errors.push('invalid_status');

    if (errors.length > 0) {
      stats.quarantinedRows++;
      for (const err of errors) {
        stats.reasons[err] = (stats.reasons[err] || 0) + 1;
      }
      quarantined.push({
        source_row: idx + 2,
        ...rowObj,
        rejection_reason: errors.join('; '),
      });
      continue;
    }

    seenOrderIds.add(orderId);
    cleaned.push({
      order_id: orderId,
      order_date: isoDate,
      customer_name: normalizeName(rowObj.customer_name),
      email,
      phone: normalizePhone(rowObj.phone),
      country_code: normalizeCountry(rowObj.country),
      amount: money.amount,
      currency: money.currency,
      status,
    });
  }

  stats.cleanedRows = cleaned.length;

  const cleanHeaders = [
    'order_id',
    'order_date',
    'customer_name',
    'email',
    'phone',
    'country_code',
    'amount',
    'currency',
    'status',
  ];
  writeCsv(args.output, cleanHeaders, cleaned);

  const quarantineHeaders = ['source_row', ...rawHeaders, 'rejection_reason'];
  writeCsv(args.quarantine, quarantineHeaders, quarantined);

  const reasonLines = Object.entries(stats.reasons)
    .map(([k, v]) => `- \`${k}\`: ${v}`)
    .join('\n') || '- None';

  const reportMd = [
    '# CSV Cleaning Audit Report',
    '',
    `- **Input file:** \`${path.basename(args.input)}\``,
    `- **Total input rows:** ${stats.totalInputRows}`,
    `- **Clean rows exported:** ${stats.cleanedRows}`,
    `- **Duplicate orders removed:** ${stats.duplicatesRemoved}`,
    `- **Rows quarantined for review:** ${stats.quarantinedRows}`,
    '',
    '## Quarantine Breakdown',
    reasonLines,
    '',
  ].join('\n');

  fs.mkdirSync(path.dirname(args.report), { recursive: true });
  fs.writeFileSync(args.report, reportMd, 'utf8');

  console.log(`Processed ${stats.totalInputRows} rows -> ${stats.cleanedRows} clean, ${stats.duplicatesRemoved} duplicates removed, ${stats.quarantinedRows} quarantined.`);
}

main();
