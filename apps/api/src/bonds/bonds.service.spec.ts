import { Test, TestingModule } from '@nestjs/testing';
import { BondsService } from './bonds.service';
import { SupabaseService } from '../common/supabase/supabase.service';
import { AuditService } from '../audit/audit.service';
import { StellarBondService } from '../escrow/stellar-bond.service';
import { WalletService } from '../escrow/wallet.service';
import { SorobanBondService } from '../escrow/soroban-bond.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('BondsService', () => {
  let service: BondsService;
  let audit: { emit: jest.Mock };
  let fromMock: jest.Mock;

  beforeEach(async () => {
    audit = { emit: jest.fn() };
    fromMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BondsService,
        { provide: SupabaseService, useValue: { admin: { from: fromMock } } },
        { provide: AuditService, useValue: audit },
        { provide: StellarBondService, useValue: { enabled: false } },
        { provide: WalletService, useValue: {} },
        { provide: SorobanBondService, useValue: { enabled: false } },
        { provide: NotificationsService, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get(BondsService);
  });

  it('emits BOND_PUBLISHED with previous status when publish succeeds', async () => {
    fromMock
      .mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn().mockResolvedValue({
              data: {
                token_id: 'bond-1',
                current_owner: 'owner-1',
                status: 'activo',
              },
              error: null,
            }),
          })),
        })),
      })
      .mockReturnValueOnce({
        update: jest.fn(() => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn().mockResolvedValue({
                data: { token_id: 'bond-1', status: 'en_venta' },
                error: null,
              }),
            })),
          })),
        })),
      });

    const result = await service.publish('bond-1', 'owner-1');

    expect(result.status).toBe('en_venta');
    expect(audit.emit).toHaveBeenCalledWith({
      type: 'bond_published',
      bondTokenId: 'bond-1',
      actorId: 'owner-1',
      payload: { previousStatus: 'activo', paymentMethods: ['sinpe', 'transferencia'] },
    });
  });

  describe('findAll (pagination)', () => {
    function buildChain(rows: unknown[], count: number) {
      const range = jest.fn().mockResolvedValue({ data: rows, count, error: null });
      const eq = jest.fn();
      const order = jest.fn();
      const select = jest.fn();
      const chain = { select, order, eq, range };
      select.mockReturnValue(chain);
      order.mockReturnValue(chain);
      eq.mockReturnValue(chain);
      return chain;
    }

    it('uses default page=1, limit=20 and exact count on page 1', async () => {
      const chain = buildChain([{ token_id: 'b-1' }], 45);
      fromMock.mockReturnValueOnce(chain);

      const res = await service.findAll('tse-1', 'tse' as never);

      expect(fromMock).toHaveBeenCalledWith('bonds');
      expect(chain.select).toHaveBeenCalledWith(expect.any(String), { count: 'exact' });
      expect(chain.order).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(chain.range).toHaveBeenCalledWith(0, 19);
      expect(res).toEqual({
        data: [{ token_id: 'b-1' }],
        total: 45,
        page: 1,
        limit: 20,
        totalPages: 3,
      });
    });

    it('computes page 2 range and preserves total count across pages', async () => {
      const chain = buildChain([{ token_id: 'b-21' }], 45);
      fromMock.mockReturnValueOnce(chain);

      const res = await service.findAll('tse-1', 'tse' as never, undefined, '2', '20');

      expect(chain.range).toHaveBeenCalledWith(20, 39);
      expect(res).toEqual({
        data: [{ token_id: 'b-21' }],
        total: 45,
        page: 2,
        limit: 20,
        totalPages: 3,
      });
    });

    it('clamps invalid page and limit values', async () => {
      const chain = buildChain([], 0);
      fromMock.mockReturnValueOnce(chain);

      const res = await service.findAll('tse-1', 'tse' as never, undefined, '-3', '500');

      expect(chain.range).toHaveBeenCalledWith(0, 99);
      expect(res).toEqual({
        data: [],
        total: 0,
        page: 1,
        limit: 100,
        totalPages: 0,
      });
    });

    it('preserves country and role filters alongside pagination', async () => {
      const tseChain = buildChain([{ token_id: 'b-cr' }], 12);
      fromMock.mockReturnValueOnce(tseChain);
      await service.findAll('tse-1', 'tse' as never, undefined, '2', '5', 'CR');
      expect(tseChain.eq).toHaveBeenCalledWith('country', 'CR');
      expect(tseChain.range).toHaveBeenCalledWith(5, 9);

      const emisorChain = buildChain([{ token_id: 'b-p1' }], 8);
      fromMock.mockReturnValueOnce(emisorChain);
      await service.findAll('emisor-1', 'emisor' as never, 'party-1', '1', '10');
      expect(emisorChain.eq).toHaveBeenCalledWith('issuer_party_id', 'party-1');
      expect(emisorChain.range).toHaveBeenCalledWith(0, 9);

      const buyerChain = buildChain([{ token_id: 'b-u1' }], 3);
      fromMock.mockReturnValueOnce(buyerChain);
      await service.findAll('buyer-1', 'comprador' as never, undefined, '1', '10');
      expect(buyerChain.eq).toHaveBeenCalledWith('current_owner', 'buyer-1');
      expect(buyerChain.range).toHaveBeenCalledWith(0, 9);
    });
  });
});
