/**
 * RFC 4180 CSV formatter for completed transfers (issue #154).
 * Pure module (no I/O) with UTF-8 BOM for Excel / Google Sheets compatibility
 * and CSV formula-injection neutralization (OWASP).
 */

export const TRANSFERS_CSV_HEADERS = [
  'bond_id',
  'transfer_date',
  'seller_name',
  'buyer_name',
  'amount_colones',
  'party_name',
] as const;

export interface TransferCsvRow {
  bondId: string;
  transferDate: string;
  sellerName: string;
  buyerName: string;
  amountColones: number;
  partyName: string;
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value == null) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const raw = String(value);
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function renderTransfersCsv(rows: TransferCsvRow[]): string {
  const lines = [
    TRANSFERS_CSV_HEADERS.join(','),
    ...rows.map((r) =>
      [r.bondId, r.transferDate, r.sellerName, r.buyerName, r.amountColones, r.partyName]
        .map((cell) => escapeCsvCell(cell))
        .join(','),
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
