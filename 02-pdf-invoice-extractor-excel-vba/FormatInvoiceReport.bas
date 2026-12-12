Attribute VB_Name = "FormatInvoiceReport"
Option Explicit

' =============================================================================
' FormatInvoiceReport
' Formats an imported extracted_invoices.csv worksheet into a styled Excel
' report with a structured table, currency/date formatting, status highlighting,
' and an automatic KPI summary block.
'
' Usage in Excel:
' 1. Open extracted_invoices.csv in Excel and save as .xlsm
' 2. Press Alt+F11 -> File -> Import File -> select FormatInvoiceReport.bas
' 3. Run Macro: FormatExtractedInvoices
' =============================================================================

Public Sub FormatExtractedInvoices()
    Dim ws As Worksheet
    Dim lastRow As Long
    Dim lastCol As Long
    Dim dataRange As Range
    Dim tbl As ListObject
    Dim r As Long
    Dim statusVal As String
    Dim prevCalc As XlCalculation

    On Error GoTo CleanExit

    prevCalc = Application.Calculation
    Application.ScreenUpdating = False
    Application.Calculation = xlCalculationManual

    Set ws = ActiveSheet
    lastRow = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
    lastCol = ws.Cells(1, ws.Columns.Count).End(xlToLeft).Column

    If lastRow < 2 Or lastCol < 11 Then
        MsgBox "Expected extracted_invoices.csv structure (at least 11 columns and 1 data row).", vbExclamation, "FormatInvoiceReport"
        GoTo CleanExit
    End If

    ' Convert range to an Excel Table if not already a table
    Set dataRange = ws.Range(ws.Cells(1, 1), ws.Cells(lastRow, lastCol))
    If ws.ListObjects.Count = 0 Then
        Set tbl = ws.ListObjects.Add(xlSrcRange, dataRange, , xlYes)
        tbl.Name = "InvoicesTable"
        tbl.TableStyle = "TableStyleMedium2"
    End If

    ' Apply date and numeric formatting
    ws.Range(ws.Cells(2, 4), ws.Cells(lastRow, 5)).NumberFormat = "yyyy-mm-dd"
    ws.Range(ws.Cells(2, 7), ws.Cells(lastRow, 9)).NumberFormat = "#,##0.00"

    ' Highlight status column (Column 11: status)
    For r = 2 To lastRow
        statusVal = LCase$(Trim$(CStr(ws.Cells(r, 11).Value)))
        Select Case statusVal
            Case "overdue"
                ws.Cells(r, 11).Interior.Color = RGB(255, 224, 224)
                ws.Cells(r, 11).Font.Color = RGB(156, 0, 6)
                ws.Cells(r, 11).Font.Bold = True
            Case "paid"
                ws.Cells(r, 11).Interior.Color = RGB(226, 239, 218)
                ws.Cells(r, 11).Font.Color = RGB(0, 97, 0)
            Case "pending"
                ws.Cells(r, 11).Interior.Color = RGB(255, 242, 204)
                ws.Cells(r, 11).Font.Color = RGB(156, 101, 0)
        End Select
    Next r

    ' Add dynamic KPI summary block below table
    Dim sumRow As Long
    sumRow = lastRow + 3

    ws.Cells(sumRow, 1).Value = "SUMMARY METRICS"
    ws.Cells(sumRow, 1).Font.Bold = True

    ws.Cells(sumRow + 1, 1).Value = "Total Invoices"
    ws.Cells(sumRow + 1, 2).Formula = "=COUNTA(B2:B" & lastRow & ")"

    ws.Cells(sumRow + 2, 1).Value = "Overdue Invoices"
    ws.Cells(sumRow + 2, 2).Formula = "=COUNTIF(K2:K" & lastRow & ",""Overdue"")"

    ws.Cells(sumRow + 3, 1).Value = "EUR Total Due"
    ws.Cells(sumRow + 3, 2).Formula = "=SUMIF(J2:J" & lastRow & ",""EUR"",I2:I" & lastRow & ")"
    ws.Cells(sumRow + 3, 2).NumberFormat = "#,##0.00"

    ws.Cells(sumRow + 4, 1).Value = "EUR Overdue Due"
    ws.Cells(sumRow + 4, 2).Formula = "=SUMIFS(I2:I" & lastRow & ",J2:J" & lastRow & ",""EUR"",K2:K" & lastRow & ",""Overdue"")"
    ws.Cells(sumRow + 4, 2).NumberFormat = "#,##0.00"

    ws.Cells(sumRow + 5, 1).Value = "USD Total Due"
    ws.Cells(sumRow + 5, 2).Formula = "=SUMIF(J2:J" & lastRow & ",""USD"",I2:I" & lastRow & ")"
    ws.Cells(sumRow + 5, 2).NumberFormat = "#,##0.00"

    ws.Columns.AutoFit

    MsgBox "Invoice report formatted successfully (" & (lastRow - 1) & " records).", vbInformation, "FormatInvoiceReport"

CleanExit:
    Application.Calculation = prevCalc
    Application.ScreenUpdating = True
    If Err.Number <> 0 Then
        MsgBox "Error " & Err.Number & ": " & Err.Description, vbCritical, "FormatInvoiceReport"
    End If
End Sub
