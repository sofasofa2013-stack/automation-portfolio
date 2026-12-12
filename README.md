# Data Cleaning, PDF Extraction & Excel Automation — Portfolio Demos

Practical, self-contained automation samples demonstrating text-only/async deliverables for spreadsheet cleanup, batch PDF document parsing, and Excel VBA reporting.

> All datasets and vendor invoices in this repository are synthetic sample data generated for demonstration.

## Demos Included

| Demo | Problem Solved | Stack | Key Outputs |
| :--- | :--- | :--- | :--- |
| [`01-csv-data-cleaner`](./01-csv-data-cleaner) | Deduplicating and normalizing messy CRM / e-commerce CSV exports without losing bad rows | Node.js (zero dependencies) | `cleaned_orders.csv`, `quarantine_rows.csv`, `cleaning_report.md` |
| [`02-pdf-invoice-extractor-excel-vba`](./02-pdf-invoice-extractor-excel-vba) | Batch-extracting invoice metadata & line items from PDFs, validating invoice math, and formatting the result in Excel | Node.js + Excel VBA (`.bas`) | `extracted_invoices.csv`, `extracted_line_items.csv`, `vendor_summary.csv`, `FormatInvoiceReport.bas` |

## Quick Run (Requires Node.js)

```bash
# Demo 1: Clean messy CSV orders -> clean CSV + quarantine CSV + audit report
node 01-csv-data-cleaner/clean_csv.js

# Demo 2: Extract 5 sample PDF invoices -> Excel-ready CSVs + vendor summary + audit report
node 02-pdf-invoice-extractor-excel-vba/extract_invoices.js
```

## Capabilities Demonstrated
- **CSV / Excel Data Cleaning:** RFC-4180 CSV handling, exact & ID-based deduplication, EU/US date normalization to ISO-8601, multi-currency parsing, phone/country normalization, and structured quarantine logs.
- **PDF Document Extraction:** Batch parsing of structured PDF files into clean tabular CSVs with automated subtotal/tax/total cross-checks.
- **Excel VBA Automation:** Ready-to-import `.bas` macro creating formatted Excel Tables (`ListObject`), conditional status highlighting, and dynamic `SUMIF`/`COUNTIF` summary KPI blocks.
