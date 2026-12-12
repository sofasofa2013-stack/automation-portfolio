# Demo 1: Messy CSV Order & CRM Cleaner

A zero-dependency Node.js CLI script that transforms inconsistent CSV exports into clean, import-ready tables while routing broken records into a separate quarantine file with explicit reasons.

## What It Fixes
- **Duplicates:** Removes exact and `order_id`-level duplicate rows (`3` removed in sample run).
- **Mixed Dates:** Standardizes `YYYY/MM/DD`, `DD-MM-YYYY`, `DD.MM.YYYY`, `MM/DD/YYYY`, and `Mon DD YYYY` into ISO-8601 (`YYYY-MM-DD`).
- **Mixed Currencies & Separators:** Parses `$1,250.50`, `€890,00`, `1 480,25 EUR`, `450,00 €`, and `USD 420.00` into separate `amount` (2 decimals) and `currency` columns.
- **Whitespace, Casing & Country Codes:** Trims excess spaces, normalizes names/emails/phones, and maps country names to ISO-2 codes (`Germany` -> `DE`).
- **Non-Destructive Quarantine:** Rows with invalid emails, unparseable dates, or missing/negative amounts are exported to `quarantine_rows.csv` with `source_row` and `rejection_reason`.

## Sample Before vs. After

**Before (`messy_orders.csv` — snippet):**
| order_id | order_date | customer_name | email | country | amount | status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ORD-1001 | `2026/02/14` | `  anna   müller ` | `ANNA.MULLER@EXAMPLE.COM` | `germany` | `$1,250.50` | `paid` |
| ORD-1011 | `24.02.2026` | `  pierre   dubois ` | `pierre.dubois@example.fr ` | `france` | `1 480,25 EUR` | `shipped` |
| ORD-1004 | `2026-02-17` | `Marco Rossi` | `marco.rossi@@example.it` | `IT` | `€1.150,75` | `paid` |

**After (`cleaned_orders.csv` — snippet):**
| order_id | order_date | customer_name | email | country_code | amount | currency | status |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| ORD-1001 | `2026-02-14` | `Anna Müller` | `anna.muller@example.com` | `DE` | `1250.50` | `USD` | `paid` |
| ORD-1011 | `2026-02-24` | `Pierre Dubois` | `pierre.dubois@example.fr` | `FR` | `1480.25` | `EUR` | `shipped` |

*(Row `ORD-1004` is routed to `quarantine_rows.csv` with `rejection_reason: invalid_email`.)*

## Usage

```bash
node clean_csv.js
```
