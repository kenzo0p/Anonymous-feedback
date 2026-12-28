/**
 * Make one CSV cell. Spreadsheets run a cell that starts with one of these
 * characters as a formula, so a leading ' turns it into plain text. This
 * matters because strangers write the text we export.
 */
function csvCell(value: string): string {
  const safe = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** A CSV download. The BOM makes spreadsheets read UTF-8 correctly. */
export function csvResponse(rows: string[][], filename: string): Response {
  const csv =
    "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
