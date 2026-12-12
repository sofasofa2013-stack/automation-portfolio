#!/usr/bin/env node
'use strict';

/**
 * Batch PDF Invoice Extractor -> Structured Excel-Ready CSVs + Audit Report
 * Zero-dependency Node.js CLI demonstrating automated document parsing and math verification.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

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

function unescapePdfString(s) {
  return s
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractTextLinesFromPdf(buffer) {
  const raw = buffer.toString('latin1');
  const lines = [];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;

  while ((match = streamRegex.exec(raw)) !== null) {
    let streamData = match[1];
    // Handle FlateDecode streams if present in external PDFs
    const dictStart = Math.max(0, match.index - 200);
    const dictChunk = raw.slice(dictStart, match.index);
    if (/\/FlateDecode/.test(dictChunk)) {
      try {
        streamData = zlib.inflateSync(Buffer.from(streamData, 'latin1')).toString('latin1');
      } catch {
        continue;
      }
    }

    const textRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
    let tMatch;
    while ((tMatch = textRegex.exec(streamData)) !== null) {
      lines.push(unescapePdfString(tMatch[1]).trim());
    }
  }
  return lines;
}

function parseInvoiceLines(fileName, lines) {
  const getField = (prefix) => {
    const found = lines.find((l) => l.startsWith(prefix));
    return found ? found.slice(prefix.length).trim() : '';
  };

  const invoiceNumber = getField('Invoice Number:');
  const vendor = getField('Vendor:');
  const issueDate = getField('Issue Date:');
  const dueDate = getField('Due Date:');
  const currency = getField('Currency:');
  const status = getField('Status:');

  const parseMoney = (text) => {
    const m = text.match(/([\d.]+)/);
    return m ? Number(m[1]) : 0;
  };

  const subtotal = parseMoney(getField('Subtotal:'));
  const taxLine = lines.find((l) => l.startsWith('Tax (')) || '';
  const tax = parseMoney(taxLine.split(':').slice(1).join(':'));
  const total = parseMoney(getField('Total Due:'));

  const items = [];
  for (const line of lines) {
    if (!line.startsWith('ITEM |')) continue;
    const m = line.match(/^ITEM \|\s*(.+?)\s*\|\s*Qty:\s*(\d+)\s*\|\s*Unit:\s*([\d.]+)\s*\|\s*LineTotal:\s*([\d.]+)$/);
    if (m) {
      items.push({
        invoice_number: invoiceNumber,
        vendor,
        description: m[1],
        qty: Number(m[2]),
        unit_price: Number(m[3]).toFixed(2),
        line_total: Number(m[4]).toFixed(2),
        currency,
      });
    }
  }

  const computedSubtotal = +items.reduce((s, it) => s + Number(it.line_total), 0).toFixed(2);
  const computedTotal = +(computedSubtotal + tax).toFixed(2);
  const mathValid = Math.abs(computedSubtotal - subtotal) < 0.01 && Math.abs(computedTotal - total) < 0.01;

  return {
    invoice: {
      source_file: fileName,
      invoice_number: invoiceNumber,
      vendor,
      issue_date: issueDate,
      due_date: dueDate,
      line_items_count: items.length,
      subtotal: subtotal.toFixed(2),
      tax: tax.toFixed(2),
      total_due: total.toFixed(2),
      currency,
      status,
      math_check: mathValid ? 'PASS' : 'MISMATCH',
    },
    items,
  };
}

function main() {
  const hasSubfolders = fs.existsSync(path.join(__dirname, 'sample_invoices'));
  const inputDir = hasSubfolders ? path.join(__dirname, 'sample_invoices') : __dirname;
  const outputDir = hasSubfolders ? path.join(__dirname, 'sample_output') : __dirname;

  const pdfFiles = fs
    .readdirSync(inputDir)
    .filter((f) => f.toLowerCase().endsWith('.pdf'))
    .sort();

  const invoices = [];
  const allItems = [];
  const vendorTotals = new Map();

  for (const file of pdfFiles) {
    const buf = fs.readFileSync(path.join(inputDir, file));
    const lines = extractTextLinesFromPdf(buf);
    const { invoice, items } = parseInvoiceLines(file, lines);
    invoices.push(invoice);
    allItems.push(...items);

    const key = `${invoice.vendor}||${invoice.currency}`;
    if (!vendorTotals.has(key)) {
      vendorTotals.set(key, {
        vendor: invoice.vendor,
        currency: invoice.currency,
        invoice_count: 0,
        total_amount: 0,
        overdue_amount: 0,
      });
    }
    const agg = vendorTotals.get(key);
    agg.invoice_count += 1;
    agg.total_amount += Number(invoice.total_due);
    if (invoice.status.toLowerCase() === 'overdue') {
      agg.overdue_amount += Number(invoice.total_due);
    }
  }

  const summaryRows = Array.from(vendorTotals.values()).map((r) => ({
    vendor: r.vendor,
    currency: r.currency,
    invoice_count: r.invoice_count,
    total_amount: r.total_amount.toFixed(2),
    overdue_amount: r.overdue_amount.toFixed(2),
  }));

  writeCsv(
    path.join(outputDir, 'extracted_invoices.csv'),
    [
      'source_file', 'invoice_number', 'vendor', 'issue_date', 'due_date',
      'line_items_count', 'subtotal', 'tax', 'total_due', 'currency', 'status', 'math_check',
    ],
    invoices
  );

  writeCsv(
    path.join(outputDir, 'extracted_line_items.csv'),
    ['invoice_number', 'vendor', 'description', 'qty', 'unit_price', 'line_total', 'currency'],
    allItems
  );

  writeCsv(
    path.join(outputDir, 'vendor_summary.csv'),
    ['vendor', 'currency', 'invoice_count', 'total_amount', 'overdue_amount'],
    summaryRows
  );

  const passed = invoices.filter((i) => i.math_check === 'PASS').length;
  const overdue = invoices.filter((i) => i.status.toLowerCase() === 'overdue');

  const report = [
    '# PDF Invoice Extraction Audit Report',
    '',
    `- **PDF files processed:** ${pdfFiles.length}`,
    `- **Line items extracted:** ${allItems.length}`,
    `- **Math validation passed:** ${passed}/${invoices.length}`,
    `- **Overdue invoices flagged:** ${overdue.length} (${overdue.map((o) => o.invoice_number).join(', ') || 'None'})`,
    '',
    '## Vendor Summary',
    '',
    '| Vendor | Currency | Invoices | Total Amount | Overdue Amount |',
    '| :--- | :---: | :---: | :---: | :---: |',
    ...summaryRows.map(
      (r) => `| ${r.vendor} | ${r.currency} | ${r.invoice_count} | ${r.total_amount} | ${r.overdue_amount} |`
    ),
    '',
  ].join('\n');

  fs.writeFileSync(path.join(outputDir, 'extraction_report.md'), report, 'utf8');
  console.log(`Extracted ${invoices.length} PDF invoices (${allItems.length} line items), math checks passed: ${passed}/${invoices.length}.`);
}

main();
