import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { AuditEventType } from '@velar/types';

const MIGRATIONS = join(__dirname, '../../../../supabase/migrations');

describe('audit event types', () => {
  const sql = readdirSync(MIGRATIONS)
    .filter((file) => file.endsWith('.sql'))
    .map((file) => readFileSync(join(MIGRATIONS, file), 'utf8'))
    .join('\n');

  it.each(Object.values(AuditEventType))('%s exists in the database enum', (type) => {
    expect(sql).toContain(`'${type}'`);
  });
});
