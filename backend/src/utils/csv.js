/**
 * Formats one CSV cell: RFC 4180 quoting, and a leading apostrophe on text that
 * a spreadsheet would run as a formula (names and addresses are user input).
 */
function csvCell(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const toCsv = (headers, rows) => [headers, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');

module.exports = { csvCell, toCsv };
