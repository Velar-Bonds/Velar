import { Test, TestingModule } from '@nestjs/testing';
import * as fs from 'node:fs';
import { Keypair } from '@stellar/stellar-sdk';
import { WalletService } from './wallet.service';
import { AuditService } from '../audit/audit.service';

jest.mock('node:fs', () => ({
  ...jest.requireActual('node:fs'),
  writeFileSync: jest.fn(),
}));

type Row = { stellar_wallet: string | null };

/** Supabase mínimo en memoria: una fila por id y la tabla de llaves. */
function fakeSupabase(rows: Record<string, Row>, keyError: { message: string } | null = null) {
  const upsert = jest.fn(async () => ({ error: keyError }));
  const from = jest.fn((table: string) => {
    if (table === 'custody_wallets') return { upsert };
    return {
      select: () => ({
        eq: (_: string, id: string) => ({
          maybeSingle: async () => ({ data: rows[id] ? { ...rows[id] } : null, error: null }),
        }),
      }),
      update: (patch: Row) => ({
        eq: (_: string, id: string) => ({
          is: () => ({
            select: () => ({
              maybeSingle: async () => {
                if (!rows[id] || rows[id].stellar_wallet) return { data: null, error: null };
                Object.assign(rows[id], patch);
                return { data: { id }, error: null };
              },
            }),
          }),
        }),
      }),
    };
  });
  return { from, upsert };
}

describe('WalletService', () => {
  let service: WalletService;
  let audit: AuditService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WalletService,
        {
          provide: AuditService,
          useValue: { emit: jest.fn() },
        },
      ],
    }).compile();

    service = module.get(WalletService);
    audit = module.get(AuditService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('createWalletRecord()', () => {
    it('emite WALLET_PROVISIONED después de crear wallet', async () => {
      jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
      const result = await service.createWalletRecord('test:user');

      expect(audit.emit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'wallet_provisioned',
          payload: expect.objectContaining({
            label: 'test:user',
            publicKey: result.publicKey,
            status: 'funded',
            network: 'testnet',
          }),
        }),
      );
    });

    it('emite WALLET_PROVISIONED con status failed si friendbot falla', async () => {
      jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Friendbot error'));
      const result = await service.createWalletRecord('test:user2');

      expect(audit.emit).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'wallet_provisioned',
          payload: expect.objectContaining({
            label: 'test:user2',
            publicKey: result.publicKey,
            status: 'failed',
          }),
        }),
      );
    });
  });

  describe('guardado de la llave', () => {
    const write = fs.writeFileSync as jest.Mock;

    function useSupabase(client: unknown) {
      (service as unknown as { supabase: unknown }).supabase = client;
    }

    afterEach(() => write.mockReset());

    it('no fondea ni devuelve la cuenta si la llave no quedó guardada', async () => {
      const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
      useSupabase(fakeSupabase({}, { message: 'relation "custody_wallets" does not exist' }));
      write.mockImplementation(() => { throw new Error('EROFS'); });

      await expect(service.createWalletRecord('ana')).rejects.toThrow(/No se guardó la llave/);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(audit.emit).not.toHaveBeenCalled();
    });

    it('en local alcanza con el archivo si falla Supabase', async () => {
      jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
      useSupabase(fakeSupabase({}, { message: 'sin tabla' }));
      const wallet = await service.createWalletRecord('ana');
      expect(service.hasKeyFor(wallet.publicKey)).toBe(true);
    });

    describe('keypairFor()', () => {
      const kp = Keypair.random();
      const keyTable = (result: unknown) => {
        const maybeSingle = jest.fn(async () => result);
        const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) };
        return { client, maybeSingle };
      };

      it('encuentra la llave que creó otra instancia y la recuerda', async () => {
        const { client, maybeSingle } = keyTable({ data: { label: 'ana', secret: kp.secret() }, error: null });
        useSupabase(client);
        await service.keypairFor(kp.publicKey());
        expect((await service.keypairFor(kp.publicKey())).publicKey()).toBe(kp.publicKey());
        expect(maybeSingle).toHaveBeenCalledTimes(1);
      });

      it('rechaza una llave que no corresponde a la cuenta', async () => {
        const { client } = keyTable({ data: { label: 'ana', secret: Keypair.random().secret() }, error: null });
        useSupabase(client);
        await expect(service.keypairFor(kp.publicKey())).rejects.toThrow(/no corresponde/);
      });

      it('distingue una llave inexistente de un fallo de la base', async () => {
        useSupabase(keyTable({ data: null, error: null }).client);
        await expect(service.keypairFor(kp.publicKey())).rejects.toThrow(/No hay llave en custodia/);
        useSupabase(keyTable({ data: null, error: { message: 'timeout' } }).client);
        await expect(service.keypairFor(kp.publicKey())).rejects.toThrow(/No se pudo leer la llave/);
      });
    });

    describe('ensureAssignedWallet()', () => {
      it('crea una sola cuenta con peticiones simultáneas', async () => {
        const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
        const rows = { u1: { stellar_wallet: null } };
        useSupabase(fakeSupabase(rows));

        const wallets = await Promise.all(
          [1, 2, 3].map(() => service.ensureAssignedWallet('profiles', 'u1', 'ana')),
        );

        expect(new Set(wallets).size).toBe(1);
        expect(rows.u1.stellar_wallet).toBe(wallets[0]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });

      it('no reemplaza la cuenta que otra instancia asignó primero', async () => {
        const rows: Record<string, Row> = { u1: { stellar_wallet: null } };
        jest.spyOn(globalThis, 'fetch').mockImplementation(async () => {
          rows.u1.stellar_wallet = 'GOTRA';
          return new Response();
        });
        useSupabase(fakeSupabase(rows));

        await expect(service.ensureAssignedWallet('profiles', 'u1', 'ana')).resolves.toBe('GOTRA');
        expect(rows.u1.stellar_wallet).toBe('GOTRA');
      });

      it('devuelve la cuenta existente sin crear otra', async () => {
        const fetchMock = jest.spyOn(globalThis, 'fetch');
        useSupabase(fakeSupabase({ p1: { stellar_wallet: 'GPARTIDO' } }));
        await expect(service.ensureAssignedWallet('parties', 'p1', 'party:PLN')).resolves.toBe('GPARTIDO');
        expect(fetchMock).not.toHaveBeenCalled();
      });

      it('permite reintentar después de un fallo', async () => {
        jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
        useSupabase(fakeSupabase({}));
        await expect(service.ensureAssignedWallet('profiles', 'u1', 'ana')).rejects.toThrow();
        useSupabase(fakeSupabase({ u1: { stellar_wallet: null } }));
        await expect(service.ensureAssignedWallet('profiles', 'u1', 'ana')).resolves.toMatch(/^G/);
      });
    });
  });
});
