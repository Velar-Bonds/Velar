import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Keypair, TransactionBuilder } from '@stellar/stellar-sdk';
import { NETWORK_PASSPHRASE } from './stellar.config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AuditService } from '../audit/audit.service';
import { AuditEventType } from '@velar/types';

export type CustodyWalletCreation = {
  publicKey: string;
  status: 'created' | 'funded' | 'failed';
  network: 'testnet' | 'mainnet';
  error?: string;
};

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);
  private readonly secretByPublic = new Map<string, string>();
  private readonly nameToPublic = new Map<string, string>();
  private readonly file = path.join(process.cwd(), '.stellar-wallets.json');
  private store: Record<string, { publicKey: string; secret: string }> = {};
  private supabase: SupabaseClient | null = null;
  /** Creaciones de cuenta en curso, por fila. */
  private readonly assigning = new Map<string, Promise<string>>();

  constructor(private audit: AuditService) {
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      this.supabase = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
      );
    }

    // 1. Wallets fijas desde STELLAR_WALLETS_JSON (producción) o archivo local (dev)
    const fromEnv = process.env.STELLAR_WALLETS_JSON;
    if (fromEnv) {
      try {
        this.store = JSON.parse(fromEnv);
        for (const [name, kp] of Object.entries(this.store)) {
          this.secretByPublic.set(kp.publicKey, kp.secret);
          this.nameToPublic.set(name, kp.publicKey);
        }
        this.logger.log(`Custodia base cargada desde STELLAR_WALLETS_JSON: ${this.secretByPublic.size} wallets`);
      } catch (e) {
        this.logger.error(`STELLAR_WALLETS_JSON inválido: ${(e as Error).message}`);
      }
    } else if (fs.existsSync(this.file)) {
      this.store = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      for (const [name, kp] of Object.entries(this.store)) {
        this.secretByPublic.set(kp.publicKey, kp.secret);
        this.nameToPublic.set(name, kp.publicKey);
      }
      this.logger.log(`Custodia base cargada desde archivo: ${this.secretByPublic.size} wallets`);
    } else {
      this.logger.warn('.stellar-wallets.json no encontrado y STELLAR_WALLETS_JSON no definido.');
    }

    // 2. Wallets de usuarios desde Supabase (async)
    this.loadWalletsFromSupabase().catch((e) =>
      this.logger.warn(`No se pudieron cargar wallets de Supabase: ${(e as Error).message}`),
    );
  }

  private async loadWalletsFromSupabase(): Promise<void> {
    if (!this.supabase) return;
    try {
      const { data, error } = await this.supabase
        .from('custody_wallets')
        .select('label, public_key, secret');
      if (error) throw new Error(error.message);
      if (!data?.length) return;
      for (const row of data) {
        if (!this.secretByPublic.has(row.public_key)) {
          this.secretByPublic.set(row.public_key, row.secret);
          this.nameToPublic.set(row.label, row.public_key);
        }
      }
      this.logger.log(`Wallets de usuarios cargadas desde Supabase: ${data.length}`);
    } catch (e) {
      this.logger.warn(`loadWalletsFromSupabase: ${(e as Error).message}`);
    }
  }

  /**
   * Guarda la llave donde sobreviva a un reinicio: Supabase o, en local, el archivo.
   * Si no se pudo guardar en ninguno, lanza: una cuenta sin llave guardada se pierde.
   */
  private async persistWallet(label: string, publicKey: string, secret: string): Promise<void> {
    let saved = false;
    let failure = 'no hay dónde guardar la llave';
    if (this.supabase) {
      try {
        const { error } = await this.supabase.from('custody_wallets').upsert(
          { label, public_key: publicKey, secret },
          { onConflict: 'public_key' },
        );
        if (error) throw new Error(error.message || 'error de Supabase');
        saved = true;
      } catch (e) {
        failure = (e as Error).message;
        this.logger.error(`No se pudo guardar la llave en Supabase: ${failure}`);
      }
    }
    if (!process.env.STELLAR_WALLETS_JSON && fs.existsSync(path.dirname(this.file))) {
      try {
        const store = { ...this.store, [label]: { publicKey, secret } };
        fs.writeFileSync(this.file, JSON.stringify(store, null, 2));
        this.store = store;
        saved = true;
      } catch (e) {
        failure = (e as Error).message;
        this.logger.warn(`No se pudo guardar wallet en archivo: ${failure}`);
      }
    }
    if (!saved) throw new Error(`No se guardó la llave de la cuenta: ${failure}`);
  }

  async createWalletRecord(label: string): Promise<CustodyWalletCreation> {
    const kp = Keypair.random();
    const publicKey = kp.publicKey();
    const key = `user:${label}:${publicKey.slice(0, 6)}`;
    // Primero la llave, después los fondos: así nunca hay una cuenta activa sin llave.
    await this.persistWallet(key, publicKey, kp.secret());
    this.secretByPublic.set(publicKey, kp.secret());
    this.nameToPublic.set(key, publicKey);

    let status: CustodyWalletCreation['status'] = 'created';
    let error: string | undefined;
    try {
      if (process.env.STELLAR_ENABLE_FRIENDBOT !== 'false') {
        const res = await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`);
        if (!res.ok && res.status !== 400) throw new Error(`friendbot ${res.status}`);
        status = 'funded';
      }
    } catch (e) {
      error = (e as Error).message;
      status = 'failed';
      this.logger.warn(`Friendbot falló para ${label}: ${error}`);
    }
    this.logger.log(`Wallet de custodia creada para ${label}: ${publicKey}`);
    await this.audit.emit({
      type: AuditEventType.WALLET_PROVISIONED,
      payload: { label, publicKey, status, network: 'testnet' },
    });
    return { publicKey, status, network: 'testnet', error };
  }

  /**
   * Devuelve la cuenta de custodia de una persona o partido y, si no tiene, la crea.
   * Varias peticiones a la vez comparten la misma creación. Entre instancias distintas
   * gana la primera que la asigna: una cuenta ya asignada nunca se reemplaza.
   */
  ensureAssignedWallet(table: 'profiles' | 'parties', id: string, label: string): Promise<string> {
    const slot = `${table}:${id}`;
    const pending = this.assigning.get(slot);
    if (pending) return pending;
    const creation = this.assignWallet(table, id, label).finally(() => this.assigning.delete(slot));
    this.assigning.set(slot, creation);
    return creation;
  }

  private async assignWallet(table: 'profiles' | 'parties', id: string, label: string): Promise<string> {
    const current = await this.assignedWallet(table, id);
    if (current) return current;

    const wallet = await this.createWalletRecord(label);
    const full = {
      stellar_wallet: wallet.publicKey,
      stellar_wallet_status: wallet.status,
      stellar_network: wallet.network,
      stellar_created_at: new Date().toISOString(),
      stellar_wallet_error: wallet.error ?? null,
    };
    let result = await this.claimWallet(table, id, full);
    if (result.error) {
      // Bases viejas sin las columnas de estado: guarda al menos la dirección.
      result = await this.claimWallet(table, id, { stellar_wallet: wallet.publicKey });
    }
    if (result.error) throw new Error(result.error.message);
    if (result.data) return wallet.publicKey;

    const winner = await this.assignedWallet(table, id);
    if (!winner) throw new Error(`No existe ${table}/${id}`);
    this.logger.warn(`${table}/${id} ya tenía cuenta; ${wallet.publicKey} queda sin usar`);
    return winner;
  }

  private async assignedWallet(table: 'profiles' | 'parties', id: string): Promise<string | null> {
    if (!this.supabase) throw new Error('Supabase no está configurado');
    const { data, error } = await this.supabase
      .from(table).select('stellar_wallet').eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data?.stellar_wallet ?? null;
  }

  /** Asigna la cuenta solo si todavía no hay una. `data` es null si otra petición ganó. */
  private claimWallet(table: 'profiles' | 'parties', id: string, patch: Record<string, unknown>) {
    return this.supabase!
      .from(table).update(patch).eq('id', id).is('stellar_wallet', null).select('id').maybeSingle();
  }

  get enabled(): boolean { return this.secretByPublic.size > 0; }
  get platformAddress(): string | undefined { return this.nameToPublic.get('platform'); }
  get issuerAddress(): string | undefined { return this.nameToPublic.get('platform'); }
  get escrowAddress(): string | undefined { return this.nameToPublic.get('escrow'); }
  hasKeyFor(publicKey: string): boolean { return this.secretByPublic.has(publicKey); }

  /**
   * Llave para firmar por una cuenta en custodia. Si esta instancia no la conoce,
   * la busca en Supabase: pudo crearla otra instancia de la API.
   */
  async keypairFor(publicKey: string): Promise<Keypair> {
    const known = this.secretByPublic.get(publicKey);
    if (known) return Keypair.fromSecret(known);

    if (this.supabase) {
      const { data, error } = await this.supabase
        .from('custody_wallets').select('label, secret').eq('public_key', publicKey).maybeSingle();
      if (error) throw new Error(`No se pudo leer la llave de ${publicKey}: ${error.message}`);
      if (data) {
        const kp = Keypair.fromSecret(data.secret);
        if (kp.publicKey() !== publicKey) throw new Error(`La llave guardada no corresponde a ${publicKey}`);
        this.secretByPublic.set(publicKey, data.secret);
        this.nameToPublic.set(data.label, publicKey);
        return kp;
      }
    }
    throw new Error(`No hay llave en custodia para ${publicKey}`);
  }

  async signXdr(unsignedXdr: string, publicKey: string): Promise<string> {
    const kp = await this.keypairFor(publicKey);
    const tx = TransactionBuilder.fromXDR(unsignedXdr, NETWORK_PASSPHRASE);
    tx.sign(kp);
    return tx.toXDR();
  }
}
