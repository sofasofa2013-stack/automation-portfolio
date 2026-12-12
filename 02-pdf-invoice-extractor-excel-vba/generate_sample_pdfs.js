#!/usr/bin/env node
'use strict';

/**
 * Generates 5 valid PDF 1.4 sample invoice files for testing extract_invoices.js.
 * Uses pure PDF syntax with valid xref offsets so any PDF viewer (Chrome/Edge/Adobe)
 * and PDF parser can open and inspect them directly.
 */

const fs = require('fs');
const path = require('path');

const SAMPLE_INVOICES = [
  {
    invoiceNumber: 'INV-2026-101',
    vendor: 'Northwind Supply Co.',
    issueDate: '2026-01-12',
    dueDate: '2026-02-11',
    currency: 'EUR',
    status: 'Paid',
    items: [
      { desc: 'Thermal Shipping Labels (20 rolls)', qty: 2, unitPrice: 45.00 },
      { desc: 'Warehouse Barcode Scanner', qty: 1, unitPrice: 189.00 },
    ],
    taxRate: 0.19,
  },
  {
    invoiceNumber: 'INV-2026-102',
    vendor: 'Alpen Logistics GmbH',
    issueDate: '2026-01-18',
    dueDate: '2026-02-02',
    currency: 'EUR',
    status: 'Overdue',
    items: [
      { desc: 'Cross-Border Pallet Freight (DE-AT)', qty: 3, unitPrice: 140.00 },
      { desc: 'Fuel Surcharge', qty: 1, unitPrice: 35.00 },
    ],
    taxRate: 0.19,
  },
  {
    invoiceNumber: 'INV-2026-103',
    vendor: 'Helios Studio Ltd.',
    issueDate: '2026-02-01',
    dueDate: '2026-03-03',
    currency: 'USD',
    status: 'Pending',
    items: [
      { desc: 'Product Photography Batch (15 SKUs)', qty: 15, unitPrice: 24.00 },
      { desc: 'Color Retouching & Web Export', qty: 1, unitPrice: 90.00 },
    ],
    taxRate: 0.0,
  },
  {
    invoiceNumber: 'INV-2026-104',
    vendor: 'Northwind Supply Co.',
    issueDate: '2026-02-08',
    dueDate: '2026-03-10',
    currency: 'EUR',
    status: 'Paid',
    items: [
      { desc: 'Corrugated Packing Boxes (250 pcs)', qty: 4, unitPrice: 62.50 },
      { desc: 'Kraft Packing Tape (36 rolls)', qty: 2, unitPrice: 28.00 },
    ],
    taxRate: 0.19,
  },
  {
    invoiceNumber: 'INV-2026-105',
    vendor: 'Alpen Logistics GmbH',
    issueDate: '2026-02-14',
    dueDate: '2026-02-28',
    currency: 'EUR',
    status: 'Overdue',
    items: [
      { desc: 'Express Courier Delivery (Munich-Zurich)', qty: 2, unitPrice: 195.00 },
      { desc: 'Customs Documentation Handling', qty: 1, unitPrice: 60.00 },
    ],
    taxRate: 0.19,
  },
];

function escapePdfText(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function buildInvoicePdf(inv) {
  const subtotal = inv.items.reduce((acc, it) => acc + it.qty * it.unitPrice, 0);
  const tax = +(subtotal * inv.taxRate).toFixed(2);
  const total = +(subtotal + tax).toFixed(2);

  const lines = [
    `INVOICE`,
    `Invoice Number: ${inv.invoiceNumber}`,
    `Vendor: ${inv.vendor}`,
    `Issue Date: ${inv.issueDate}`,
    `Due Date: ${inv.dueDate}`,
    `Currency: ${inv.currency}`,
    `Status: ${inv.status}`,
    `------------------------------------------------------------`,
    `LINE ITEMS:`,
  ];

  for (const it of inv.items) {
    const lineTotal = (it.qty * it.unitPrice).toFixed(2);
    lines.push(`ITEM | ${it.desc} | Qty: ${it.qty} | Unit: ${it.unitPrice.toFixed(2)} | LineTotal: ${lineTotal}`);
  }

  lines.push(`------------------------------------------------------------`);
  lines.push(`Subtotal: ${subtotal.toFixed(2)} ${inv.currency}`);
  lines.push(`Tax (${Math.round(inv.taxRate * 100)}%): ${tax.toFixed(2)} ${inv.currency}`);
  lines.push(`Total Due: ${total.toFixed(2)} ${inv.currency}`);

  const streamOps = ['BT', '/F1 11 Tf', '50 760 Td', '16 TL'];
  lines.forEach((line, i) => {
    const escaped = escapePdfText(line);
    if (i === 0) {
      streamOps.push(`(${escaped}) Tj`);
    } else {
      streamOps.push(`T* (${escaped}) Tj`);
    }
  });
  streamOps.push('ET');
  const streamContent = streamOps.join('\n') + '\n';
  const streamLen = Buffer.byteLength(streamContent, 'utf8');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${streamLen} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  let body = header;
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, 'utf8');
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(body + xref + trailer, 'utf8');
}

function main() {
  const outDir = fs.existsSync(path.join(__dirname, 'sample_invoices'))
    ? path.join(__dirname, 'sample_invoices')
    : __dirname;
  fs.mkdirSync(outDir, { recursive: true });
  for (const inv of SAMPLE_INVOICES) {
    const filePath = path.join(outDir, `${inv.invoiceNumber}.pdf`);
    fs.writeFileSync(filePath, buildInvoicePdf(inv));
  }
  console.log(`Generated ${SAMPLE_INVOICES.length} sample PDF invoices in ${outDir}`);
}

main();
