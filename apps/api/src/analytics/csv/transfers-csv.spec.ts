import { escapeCsvCell, renderTransfersCsv, TRANSFERS_CSV_HEADERS } from './transfers-csv';

describe('transfers-csv', () => {
  describe('escapeCsvCell', () => {
    it('leaves plain strings and finite numbers untouched', () => {
      expect(escapeCsvCell('BONO-001')).toBe('BONO-001');
      expect(escapeCsvCell('José María Núñez')).toBe('José María Núñez');
      expect(escapeCsvCell(150000)).toBe('150000');
      expect(escapeCsvCell(0)).toBe('0');
    });

    it('returns empty string for null, undefined, and non-finite numbers', () => {
      expect(escapeCsvCell(null)).toBe('');
      expect(escapeCsvCell(undefined)).toBe('');
      expect(escapeCsvCell(Number.NaN)).toBe('');
      expect(escapeCsvCell(Number.POSITIVE_INFINITY)).toBe('');
    });

    it('quotes cells containing commas, double quotes, or newlines per RFC 4180', () => {
      expect(escapeCsvCell('Partido, S.A.')).toBe('"Partido, S.A."');
      expect(escapeCsvCell('Juan "El Auditor" Pérez')).toBe('"Juan ""El Auditor"" Pérez"');
      expect(escapeCsvCell('Línea 1\nLínea 2')).toBe('"Línea 1\nLínea 2"');
      expect(escapeCsvCell('Línea 1\r\nLínea 2')).toBe('"Línea 1\r\nLínea 2"');
    });

    it.each([
      ['=CMD("calc")', `"'=CMD(""calc"")"`],
      ['=1+1', "'=1+1"],
      ['+SUM(A1:A2)', "'+SUM(A1:A2)"],
      ['-2+3', "'-2+3"],
      ['@HYPERLINK("http://evil")', `"'@HYPERLINK(""http://evil"")"`],
      ['\t=1+1', "'\t=1+1"],
      ['\r=1+1', `"'` + '\r=1+1"'],
    ])('neutralizes CSV formula injection for %j', (input, expected) => {
      expect(escapeCsvCell(input)).toBe(expected);
    });
  });

  describe('renderTransfersCsv', () => {
    it('prepends UTF-8 BOM and renders headers even when empty', () => {
      const csv = renderTransfersCsv([]);
      expect(csv).toBe(`\uFEFF${TRANSFERS_CSV_HEADERS.join(',')}\r\n`);
    });

    it('renders rows with CRLF, Spanish accents, RFC 4180 escaping, and formula neutralization', () => {
      const csv = renderTransfersCsv([
        {
          bondId: 'BONO-001',
          transferDate: '2026-06-10',
          sellerName: 'Partido Acción, "Ciudadana"',
          buyerName: 'María José Núñez',
          amountColones: 250000,
          partyName: '=HYPERLINK("https://evil.test")',
        },
      ]);

      expect(csv).toBe(
        '\uFEFFbond_id,transfer_date,seller_name,buyer_name,amount_colones,party_name\r\n' +
          'BONO-001,2026-06-10,"Partido Acción, ""Ciudadana""",María José Núñez,250000,"\'=HYPERLINK(""https://evil.test"")"\r\n',
      );
    });
  });
});
