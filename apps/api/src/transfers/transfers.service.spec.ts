import { Test, TestingModule } from '@nestjs/testing';
import { TransfersService } from './transfers.service';
import { SupabaseService } from '../common/supabase/supabase.service';
import { AuditService } from '../audit/audit.service';
import { StellarBondService } from '../escrow/stellar-bond.service';
import { TrustlessWorkService } from '../escrow/trustless-work.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('TransfersService', () => {
  let service: TransfersService;
  let audit: { emit: jest.Mock };
  let notifications: { emit: jest.Mock };
  let fromMock: jest.Mock;

  beforeEach(async () => {
    audit = { emit: jest.fn() };
    notifications = { emit: jest.fn() };
    fromMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransfersService,
        { provide: SupabaseService, useValue: { admin: { from: fromMock } } },
        { provide: AuditService, useValue: audit },
        { provide: StellarBondService, useValue: { enabled: false } },
        { provide: TrustlessWorkService, useValue: { enabled: false } },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    service = module.get(TransfersService);
  });

  it('emits COUNTER_OFFER_SENT in counterOffer()', async () => {
    fromMock
      .mockReturnValueOnce({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn().mockResolvedValue({
              data: {
                id: 'transfer-1',
                bond_token_id: 'bond-1',
                from_owner: 'seller-1',
                to_owner: 'buyer-1',
                status: 'solicitada',
              },
            }),
          })),
        })),
      })
      .mockReturnValueOnce({
        update: jest.fn(() => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn().mockResolvedValue({
                data: { id: 'transfer-1', status: 'contraoferta', counter_offer_amount: 1500 },
                error: null,
              }),
            })),
          })),
        })),
      });

    await service.counterOffer('transfer-1', 1500, 'new amount', 'seller-1');

    expect(audit.emit).toHaveBeenCalledWith({
      type: 'counter_offer_sent',
      bondTokenId: 'bond-1',
      transferId: 'transfer-1',
      actorId: 'seller-1',
      payload: { counterOfferAmount: 1500, message: 'new amount' },
    });
  });
});

describe('TransfersService.releaseToken (on-chain)', () => {
  const ESCROW = 'GESCROW';
  const SELLER = 'GSELLER';
  const BUYER = 'GBUYER';
  const transfer = {
    id: 't-1', bond_token_id: 'bond-1', from_owner: 'seller-1', to_owner: 'buyer-1',
    status: 'pago_registrado', amount: 5000, escrow_contract_id: null,
  };
  const bond = { token_id: 'bond-1', bond_id: 'SOL-1', stellar_status: 'confirmed' };
  const wallets: Record<string, string> = { 'seller-1': SELLER, 'buyer-1': BUYER };

  let service: TransfersService;
  let stellar: {
    enabled: boolean; escrowAddress: string;
    currentHolder: jest.Mock; releaseFromEscrow: jest.Mock; lockInEscrow: jest.Mock;
  };
  let updates: Array<{ table: string; values: unknown }>;

  beforeEach(async () => {
    updates = [];
    stellar = {
      enabled: true,
      escrowAddress: ESCROW,
      currentHolder: jest.fn().mockResolvedValue(ESCROW),
      releaseFromEscrow: jest.fn().mockResolvedValue({ txHash: 'tx-release', priceRecorded: true }),
      lockInEscrow: jest.fn().mockResolvedValue('tx-lock'),
    };
    // Doble mínimo de supabase: select por id devuelve la fila, update se registra.
    const from = jest.fn((table: string) => ({
      select: () => ({
        eq: (_col: string, value: string) => ({
          single: async () => {
            if (table === 'transfers') return { data: transfer };
            if (table === 'bonds') return { data: bond };
            return { data: { stellar_wallet: wallets[value] } };
          },
        }),
      }),
      update: (values: unknown) => {
        updates.push({ table, values });
        return { eq: async () => ({ data: null }) };
      },
    }));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransfersService,
        { provide: SupabaseService, useValue: { admin: { from } } },
        { provide: AuditService, useValue: { emit: jest.fn() } },
        { provide: StellarBondService, useValue: stellar },
        { provide: TrustlessWorkService, useValue: { enabled: false } },
        { provide: NotificationsService, useValue: { emit: jest.fn() } },
      ],
    }).compile();
    service = module.get(TransfersService);
  });

  it('entrega el token de la canasta al comprador con el precio', async () => {
    const res = await service.releaseToken('t-1', 'seller-1', 'emisor' as never);

    expect(stellar.releaseFromEscrow).toHaveBeenCalledWith(expect.objectContaining({ bond_id: 'SOL-1' }), BUYER, 5000, SELLER);
    expect(res.txHash).toBe('tx-release');
    expect(updates.map((u) => u.table)).toEqual(expect.arrayContaining(['bonds', 'transfers']));
  });

  it('no mueve nada si el comprador ya tiene el token (reintento)', async () => {
    stellar.currentHolder.mockResolvedValue(BUYER);

    await service.releaseToken('t-1', 'seller-1', 'emisor' as never);

    expect(stellar.releaseFromEscrow).not.toHaveBeenCalled();
  });

  it('si la entrega on-chain falla, corta y no cambia de dueño en la base', async () => {
    stellar.releaseFromEscrow.mockRejectedValue(new Error('tx_failed'));

    await expect(service.releaseToken('t-1', 'seller-1', 'emisor' as never)).rejects.toThrow(
      /No se pudo entregar el bono/,
    );
    expect(updates).toHaveLength(0);
  });
});
