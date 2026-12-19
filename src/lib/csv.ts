// CSV that opens straight in Excel set to Spanish: semicolons (Excel in
// Spanish uses the comma for decimals), CRLF and a UTF-8 BOM for accents.

const SEPARATOR = ";";

/**
 * Quotes a cell when needed and neutralises formulas: a cell starting with
 * = + - @ (or tab/CR) would run as a formula in Excel (CSV injection, OWASP).
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(SEPARATOR)).join("\r\n")}\r\n`;
}
