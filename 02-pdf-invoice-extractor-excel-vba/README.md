# Demo 2: Batch PDF Invoice Extractor + Excel VBA Report Formatter

Extracts structured invoice fields and line items from a folder of PDF invoices, validates every invoice's math (`sum(line_items) + tax == total_due`), generates Excel-ready CSV outputs and a vendor summary, and provides an Excel VBA macro to style the imported sheet in one click.

## Files
- `INV-2026-101.pdf` .. `INV-2026-105.pdf` — 5 valid PDF 1.4 sample invoices.
- `extract_invoices.js` — Zero-dependency Node.js CLI parser + math auditor.
- `generate_sample_pdfs.js` — Script used to generate the synthetic sample PDFs.
- `extracted_invoices.csv` — One normalized row per invoice with `math_check` (`PASS`/`MISMATCH`).
- `extracted_line_items.csv` — Granular line-item table across all invoices.
- `vendor_summary.csv` — Aggregated totals and overdue amounts by vendor and currency.
- `extraction_report.md` — Markdown audit summary.
- `FormatInvoiceReport.bas` — Excel VBA macro that converts `extracted_invoices.csv` into a formatted Excel Table (`InvoicesTable`), highlights `Overdue` / `Paid` / `Pending` statuses, and appends a dynamic `SUMIF`/`COUNTIF` KPI summary block.

## Sample Output (`extraction_report.md`)
- **PDF files processed:** 5
- **Line items extracted:** 10
- **Math validation passed:** 5/5
- **Overdue invoices flagged:** 2 (`INV-2026-102`, `INV-2026-105`)

| Vendor | Currency | Invoices | Total Amount | Overdue Amount |
| :--- | :---: | :---: | :---: | :---: |
| Northwind Supply Co. | EUR | 2 | 696.15 | 0.00 |
| Alpen Logistics GmbH | EUR | 2 | 1076.95 | 1076.95 |
| Helios Studio Ltd. | USD | 1 | 450.00 | 0.00 |

## Usage

```bash
# Run PDF extraction on the sample PDFs
node extract_invoices.js
```

### Applying the Excel VBA Macro
1. Open `extracted_invoices.csv` in Microsoft Excel and save as `.xlsm`.
2. Press `Alt + F11` -> **File** -> **Import File...** -> select `FormatInvoiceReport.bas`.
3. Run macro **`FormatExtractedInvoices`**.
