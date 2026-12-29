import { ForbiddenException } from '@nestjs/common';
import { ReportsService } from './reports.service';

function setup(row: Record<string, unknown>) {
  const single = jest.fn().mockResolvedValue({ data: row, error: null });
  const query: Record<string, jest.Mock> = { single };
  for (const method of ['insert', 'update', 'select', 'eq']) query[method] = jest.fn(() => query);
  const audit = { emit: jest.fn().mockResolvedValue(undefined) };
  const service = new ReportsService({ admin: { from: () => query } } as any, audit as any);
  return { service, audit };
}

describe('ReportsService', () => {
  it('records the submission in the audit log', async () => {
    const { service, audit } = setup({ id: 'r1' });
    await service.create({ title: 'Enero', description: 'Detalle' }, 'user-1', 'party-1');
    expect(audit.emit).toHaveBeenCalledWith({
      type: 'report_submitted',
      actorId: 'user-1',
      payload: { reportId: 'r1' },
    });
  });

  it('records the review in the audit log', async () => {
    const { service, audit } = setup({ id: 'r1' });
    await service.review('r1', 'observado', 'Falta un dato', 'tse-1', 'tse');
    expect(audit.emit).toHaveBeenCalledWith({
      type: 'report_marked_reviewed',
      actorId: 'tse-1',
      payload: { reportId: 'r1', status: 'observado', notes: 'Falta un dato' },
    });
  });

  it('does not let a party review a report', async () => {
    const { service, audit } = setup({ id: 'r1' });
    await expect(service.review('r1', 'aprobado', undefined, 'p-1', 'emisor')).rejects.toThrow(ForbiddenException);
    expect(audit.emit).not.toHaveBeenCalled();
  });
});
