import { Injectable, Logger } from '@nestjs/common';
import {
  Asset, Horizon, Keypair, Memo, Operation, TransactionBuilder, BASE_FEE,
} from '@stellar/stellar-sdk';
import {
  STELLAR_NETWORK, NETWORK_PASSPHRASE, HORIZON_URL, explorerAssetUrl, explorerTxUrl,
} from './stellar.config';
import { WalletService } from './wallet.service';

/**
 * Representa cada bono como un TOKEN real en Stellar (testnet).
 *
 * - El bono = un activo Stellar de 1 unidad, emitido por una cuenta emisora propia
 *   del bono que se bloquea al emitir (nadie puede emitir más). Los bonos viejos
 *   siguen con la cuenta plataforma como emisora.
 * - "Tener el bono" = tener ese activo en la cuenta de custodia del dueño.
 * - Transferir = mover el activo:  dueño -> canasta(escrow) -> nuevo dueño.
 * - La historia vive en el ledger de Stellar (pagos del activo), visible en
 *   stellar.expert y leíble por VELAR.
 *
 * Custodia asistida: el backend firma con las llaves (WalletService). El usuario
 * no maneja wallets. No hay dinero involucrado: solo se mueve el token del bono.
 */
// USDC en Stellar testnet (Circle)
const USDC_ISSUER_TESTNET = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const USDC_ISSUER_MAINNET = 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN';
const USDC_ISSUER = STELLAR_NETWORK === 'mainnet' ? USDC_ISSUER_MAINNET : USDC_ISSUER_TESTNET;

/** XLM con que la plataforma crea la cuenta emisora de cada bono (2 reservas base + margen). */
const BOND_ISSUER_STARTING_XLM = '1.5';

/** Límite de trustline de un bono: es una sola unidad. */
const BOND_TRUSTLINE_LIMIT = '1';

/** Límite de trustline de una moneda (VCRC, USDC): el máximo que permite Stellar. */
const CURRENCY_TRUSTLINE_LIMIT = '922337203685.4775807';

/**
 * Referencia a un bono: su bond_id (bonos viejos, emitidos por la plataforma) o la
 * fila con su emisora propia (`stellar_issuer_public_key`).
 */
export type BondRef = string | { bond_id: string; stellar_issuer_public_key?: string | null };

type StellarBalance = {
  asset_code?: string;
  asset_issuer?: string;
  balance?: string;
  limit?: string;
};

type StellarAssetAccount = {
  account_id?: string;
  balances: StellarBalance[];
};

@Injectable()
export class StellarBondService {
  private readonly logger = new Logger(StellarBondService.name);
  private readonly server = new Horizon.Server(HORIZON_URL);

  constructor(private wallets: WalletService) {}

  get enabled(): boolean {
    return (
      this.wallets.enabled &&
      !!this.wallets.issuerAddress &&
      !!this.wallets.escrowAddress
    );
  }

  /** Código de activo Stellar a partir del bondId (alfanumérico, máx. 12). */
  assetCodeFor(bondId: string): string {
    const code = bondId.replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
    return code || 'BOND';
  }

  private bondIdOf(bond: BondRef): string {
    return typeof bond === 'string' ? bond : bond.bond_id;
  }

  /** Emisora del bono: la propia si la tiene; si no (bonos viejos), la plataforma. */
  private issuerOf(bond: BondRef): string {
    return (typeof bond === 'string' ? undefined : bond.stellar_issuer_public_key) || this.wallets.issuerAddress!;
  }

  private assetFor(bond: BondRef): Asset {
    return new Asset(this.assetCodeFor(this.bondIdOf(bond)), this.issuerOf(bond));
  }

  /** Activo VCRC: representación en Stellar de colones, emitido por la plataforma. */
  private paymentAsset(): Asset {
    return new Asset('VCRC', this.wallets.issuerAddress!);
  }

  /** URL del explorador para ver el asset VCRC y sus volúmenes acumulados. */
  paymentAssetExplorerUrl(): string {
    return explorerAssetUrl('VCRC', this.wallets.issuerAddress!);
  }

  /** Explorador público para ver el activo del bono en la blockchain. */
  explorerUrl(bond: BondRef): string {
    const asset = this.assetFor(bond);
    return explorerAssetUrl(asset.getCode(), asset.getIssuer());
  }

  private async hasTrustline(account: string, asset: Asset): Promise<boolean> {
    const acc = await this.server.loadAccount(account);
    return acc.balances.some(
      (b: StellarBalance) => b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer(),
    );
  }

  /** Asegura trustline al asset VCRC (usado por TW antes del deploy). */
  async ensureVcrcTrustline(account: string): Promise<void> {
    const vcrc = new Asset('VCRC', this.wallets.issuerAddress!);
    return this.ensureTrustline(account, vcrc, CURRENCY_TRUSTLINE_LIMIT);
  }

  /** Asegura trustline al token del bono (usado por TW antes de liberar al comprador). */
  async ensureBondTrustline(account: string, bond: BondRef): Promise<void> {
    return this.ensureTrustline(account, this.assetFor(bond));
  }

  usdcAsset(): Asset {
    return new Asset('USDC', USDC_ISSUER);
  }

  get usdcIssuer(): string {
    return USDC_ISSUER;
  }

  /** Asegura trustline USDC en la cuenta indicada. */
  async ensureUsdcTrustline(account: string): Promise<void> {
    return this.ensureTrustline(account, this.usdcAsset(), CURRENCY_TRUSTLINE_LIMIT);
  }

  /**
   * Envía USDC de la wallet platform al comprador para que pueda fondear el escrow.
   * En testnet la platform recibe USDC del faucet de Circle; en prod esto sería
   * el comprador depositando USDC real antes de la oferta.
   */
  async provisionUsdc(buyerAddress: string, amount: number): Promise<string> {
    const usdc = this.usdcAsset();
    await this.ensureTrustline(buyerAddress, usdc, CURRENCY_TRUSTLINE_LIMIT);
    const kp = await this.wallets.keypairFor(this.wallets.issuerAddress!);
    // La cuenta issuer/platform actúa como reserva de USDC para testnet
    const src = await this.server.loadAccount(this.wallets.issuerAddress!);
    const hasTrustline = await this.hasTrustline(this.wallets.issuerAddress!, usdc);
    if (!hasTrustline) {
      throw new Error('La cuenta plataforma no tiene USDC. Correr npm run provision:usdc');
    }
    const tx = new TransactionBuilder(src, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(Operation.payment({
        destination: buyerAddress,
        asset: usdc,
        amount: amount.toFixed(7),
      }))
      .addMemo(Memo.text('escrow:provision'))
      .setTimeout(60)
      .build();
    tx.sign(kp);
    const res = await this.server.submitTransaction(tx);
    this.logger.log(`USDC provisionado: ${amount} USDC → ${buyerAddress} (${res.hash})`);
    return res.hash;
  }

  /**
   * Asegura que `account` confíe en el activo con al menos `limit` (changeTrust),
   * firmado en custodia. Un bono es una sola unidad, por eso el límite por defecto es 1;
   * las monedas (VCRC, USDC) necesitan CURRENCY_TRUSTLINE_LIMIT. Si la trustline ya
   * existe con un límite menor, lo sube.
   */
  private async ensureTrustline(
    account: string,
    asset: Asset,
    limit: string = BOND_TRUSTLINE_LIMIT,
  ): Promise<void> {
    const src = await this.server.loadAccount(account);
    const line = src.balances.find(
      (b: StellarBalance) => b.asset_code === asset.getCode() && b.asset_issuer === asset.getIssuer(),
    ) as StellarBalance | undefined;
    if (line && Number(line.limit) >= Number(limit)) return;
    const kp = await this.wallets.keypairFor(account);
    const tx = new TransactionBuilder(src, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(Operation.changeTrust({ asset, limit }))
      .setTimeout(60)
      .build();
    tx.sign(kp);
    await this.server.submitTransaction(tx);
  }

  /** Paga 1 unidad del activo de `from` a `to`, firmado por `from` (custodia). */
  private async payOne(from: string, to: string, asset: Asset, memoText?: string): Promise<{ txHash: string; ledger: number }> {
    const kp = await this.wallets.keypairFor(from);
    const src = await this.server.loadAccount(from);
    const builder = new TransactionBuilder(src, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(Operation.payment({ destination: to, asset, amount: '1' }))
      .setTimeout(60);
    if (memoText) {
      // Stellar memo TEXT permite hasta 28 bytes UTF-8
      builder.addMemo(Memo.text(memoText.slice(0, 28)));
    }
    const tx = builder.build();
    tx.sign(kp);
    const res = await this.server.submitTransaction(tx);
    return { txHash: res.hash, ledger: res.ledger };
  }

  /**
   * Emite el token del bono con una cuenta emisora propia, en una sola transacción:
   *  1. la plataforma crea la cuenta emisora del bono,
   *  2. el dueño abre la trustline al activo,
   *  3. la emisora le paga 1 unidad,
   *  4. la emisora se bloquea (peso de la llave maestra en 0): nadie puede emitir más.
   * La llave de la emisora no se guarda: después del paso 4 ya no sirve para nada.
   * Devuelve el código del activo, la emisora y el hash de la transacción.
   */
  async issueBond(bondId: string, ownerAddress: string) {
    const platform = this.wallets.issuerAddress!;
    const issuerKp = Keypair.random();
    const asset = new Asset(this.assetCodeFor(bondId), issuerKp.publicKey());

    const src = await this.server.loadAccount(platform);
    const tx = new TransactionBuilder(src, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(Operation.createAccount({
        destination: issuerKp.publicKey(),
        startingBalance: BOND_ISSUER_STARTING_XLM,
      }))
      .addOperation(Operation.changeTrust({ source: ownerAddress, asset, limit: '1' }))
      .addOperation(Operation.payment({ source: issuerKp.publicKey(), destination: ownerAddress, asset, amount: '1' }))
      .addOperation(Operation.setOptions({ source: issuerKp.publicKey(), masterWeight: 0 }))
      .addMemo(Memo.text(`VELAR:issue:${bondId}`.slice(0, 28)))
      .setTimeout(60)
      .build();
    tx.sign(await this.wallets.keypairFor(platform), await this.wallets.keypairFor(ownerAddress), issuerKp);

    const res = await this.server.submitTransaction(tx);
    this.logger.log(`Bono ${bondId} emitido on-chain  a  ${ownerAddress}, emisora ${issuerKp.publicKey()} bloqueada (${res.hash})`);
    return { assetCode: asset.getCode(), issuer: asset.getIssuer(), owner: ownerAddress, txHash: res.hash, ledger: res.ledger };
  }

  /**
   * Registra el precio de venta on-chain emitiendo VCRC al vendedor.
   * El movimiento del token del bono lo hace Trustless Work (releaseFunds).
   */
  async recordPrice(
    bondId: string,
    amount: number,
    sellerAddress: string,
  ): Promise<{ txHash: string; priceRecorded: boolean }> {
    const vcrc = this.paymentAsset();
    const wantsPrice = !!sellerAddress && amount > 0 && sellerAddress !== this.wallets.issuerAddress;
    if (!wantsPrice) return { txHash: '', priceRecorded: false };
    try {
      await this.ensureTrustline(sellerAddress, vcrc, CURRENCY_TRUSTLINE_LIMIT);
    } catch (e) {
      this.logger.warn(`trustline VCRC para vendedor falló: ${(e as Error).message}`);
      return { txHash: '', priceRecorded: false };
    }
    const issuerKp = await this.wallets.keypairFor(this.wallets.issuerAddress!);
    const issuerSrc = await this.server.loadAccount(this.wallets.issuerAddress!);
    const tx = new TransactionBuilder(issuerSrc, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(Operation.payment({
        destination: sellerAddress,
        asset: vcrc,
        amount: amount.toFixed(7),
      }))
      .addMemo(Memo.text(`sold:${amount}CRC`.slice(0, 28)))
      .setTimeout(60)
      .build();
    tx.sign(issuerKp);
    const res = await this.server.submitTransaction(tx);
    this.logger.log(`Precio ₡${amount} VCRC registrado on-chain → ${sellerAddress} (${res.hash})`);
    return { txHash: res.hash, priceRecorded: true };
  }

  /** Cuenta canasta (escrow) que retiene el token del bono durante la venta. */
  get escrowAddress(): string | undefined {
    return this.wallets.escrowAddress;
  }

  /**
   * Mueve el token del bono del dueño a la canasta (escrow) al aceptar la venta.
   * El escrow de Trustless Work solo custodia el USDC simbólico del pago; el
   * token del bono lo retiene esta cuenta hasta releaseFromEscrow/returnFromEscrow.
   */
  async lockInEscrow(bond: BondRef, ownerAddress: string, amount?: number): Promise<string> {
    const bondId = this.bondIdOf(bond);
    const asset = this.assetFor(bond);
    await this.ensureTrustline(this.wallets.escrowAddress!, asset);
    const memo = amount ? `escrow:${amount}` : `escrow:${bondId}`;
    const { txHash } = await this.payOne(ownerAddress, this.wallets.escrowAddress!, asset, memo);
    this.logger.log(`Bono ${bondId}  a  escrow (${txHash})`);
    return txHash;
  }

  /** Devuelve el token desde la canasta de escrow al dueño original (cancelación). */
  async returnFromEscrow(bond: BondRef, originalOwnerAddress: string): Promise<string> {
    const bondId = this.bondIdOf(bond);
    const asset = this.assetFor(bond);
    await this.ensureTrustline(originalOwnerAddress, asset);
    const { txHash } = await this.payOne(this.wallets.escrowAddress!, originalOwnerAddress, asset, `return:${bondId}`.slice(0, 28));
    this.logger.log(`Bono ${bondId}  de  escrow (devuelto al dueño ${originalOwnerAddress}, tx ${txHash})`);
    return txHash;
  }

  /**
   * Libera el token de la canasta al nuevo dueño Y registra el precio pagado on-chain.
   *
   * En una sola transacción atómica firmada por escrow + issuer:
   *  - Op 1: paga 1 unidad del token bono: escrow  a  comprador
   *  - Op 2 (opcional, si hay precio y vendedor): paga VCRC: issuer  a  vendedor
   *
   * Combinarlas en una sola tx evita race conditions de sequence number y
   * garantiza que el cambio de dueño y el registro del precio sean atómicos.
   */
  async releaseFromEscrow(
    bond: BondRef,
    newOwnerAddress: string,
    amount?: number,
    sellerAddress?: string,
  ): Promise<{ txHash: string; priceRecorded: boolean }> {
    const bondId = this.bondIdOf(bond);
    const asset = this.assetFor(bond);
    const vcrc = this.paymentAsset();
    // Asegura trustlines (en txs separadas, son idempotentes y rápidas)
    await this.ensureTrustline(newOwnerAddress, asset);
    const wantsPrice = !!sellerAddress && !!amount && amount > 0 && sellerAddress !== this.wallets.issuerAddress;
    if (wantsPrice) {
      try { await this.ensureTrustline(sellerAddress!, vcrc, CURRENCY_TRUSTLINE_LIMIT); }
      catch (e) { this.logger.warn(`trustline VCRC falló: ${(e as Error).message}`); }
    }

    const issuerKp = await this.wallets.keypairFor(this.wallets.issuerAddress!);
    const escrowKp = await this.wallets.keypairFor(this.wallets.escrowAddress!);
    const escrowSrc = await this.server.loadAccount(this.wallets.escrowAddress!);
    const memo = amount ? `sold:${amount}CRC` : `sold:${bondId}`;

    const builder = new TransactionBuilder(escrowSrc, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(Operation.payment({
        destination: newOwnerAddress,
        asset,
        amount: '1',
      }))
      .addMemo(Memo.text(memo.slice(0, 28)))
      .setTimeout(60);

    if (wantsPrice) {
      builder.addOperation(Operation.payment({
        source: this.wallets.issuerAddress!,
        destination: sellerAddress!,
        asset: vcrc,
        amount: amount!.toFixed(7),
      }));
    }

    const tx = builder.build();
    tx.sign(escrowKp);
    if (wantsPrice) tx.sign(issuerKp);

    try {
      const res = await this.server.submitTransaction(tx);
      this.logger.log(`Bono ${bondId} liberado  a  ${newOwnerAddress} (${res.hash})${wantsPrice ? ` + ₡${amount} VCRC  a  ${sellerAddress}` : ''}`);
      return { txHash: res.hash, priceRecorded: wantsPrice };
    } catch (e: any) {
      const codes = e?.response?.data?.extras?.result_codes;
      const detail = codes ? JSON.stringify(codes) : (e as Error).message;
      this.logger.warn(`releaseFromEscrow falló: ${detail}`);
      throw e;
    }
  }

  /** Devuelve la cuenta que actualmente tiene el token (dueño on-chain). */
  async currentHolder(bond: BondRef): Promise<string | null> {
    const asset = this.assetFor(bond);
    const accounts = await this.server.accounts().forAsset(asset).call();
    const holder = (accounts.records as StellarAssetAccount[]).find((a) =>
      a.balances.some(
        (b: StellarBalance) =>
          b.asset_code === asset.getCode() &&
          b.asset_issuer === asset.getIssuer() &&
          parseFloat(b.balance) > 0,
      ),
    );
    return holder?.account_id ?? null;
  }

  /** Link a una transacción Stellar en el explorador público. */
  txExplorerUrl(txHash: string): string {
    return explorerTxUrl(txHash);
  }

  /** Passphrase de la red activa (para que el front firme con la red correcta). */
  get networkPassphrase(): string {
    return NETWORK_PASSPHRASE;
  }

  /**
   * SELF-CUSTODY: construye (sin firmar) la transacción que transfiere el token
   * del bono desde `source` (wallet propia del vendedor) hacia `destination`.
   * El front la firma con Freighter y la reenvía a submitSignedXdr. El backend
   * NO firma nada en este camino: es 100% no custodial.
   */
  async buildBondPaymentXdr(source: string, destination: string, bond: BondRef): Promise<string> {
    const bondId = this.bondIdOf(bond);
    const asset = this.assetFor(bond);
    const account = await this.server.loadAccount(source);
    const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
      .addOperation(Operation.payment({ destination, asset, amount: '1' }))
      .addMemo(Memo.text(`self:${bondId}`.slice(0, 28)))
      .setTimeout(300)
      .build();
    return tx.toXDR();
  }

  /** SELF-CUSTODY: somete a Horizon un XDR ya firmado por el front (Freighter). */
  async submitSignedXdr(signedXdr: string): Promise<{ hash: string }> {
    const tx = TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE);
    const res = await this.server.submitTransaction(tx);
    return { hash: res.hash };
  }

  /**
   * DvP atómico (compra instantánea con wallet): construye una sola tx que
   *  - (si hace falta) abre la trustline del bono en la wallet del comprador,
   *  - paga USDC del comprador al vendedor,
   *  - mueve el token del bono del vendedor al comprador.
   *
   * source = comprador (paga el fee y firma con Freighter). La op del bono la
   * co-firma el backend con la llave custodial del vendedor: así el token solo
   * se mueve si el pago en USDC ocurre en la MISMA transacción (atómico). El
   * vendedor no necesita estar online.
   */
  async buildInstantBuyXdr(params: {
    buyerAddress: string;
    sellerAddress: string;
    bondId: BondRef;
    usdcAmount: string;
  }): Promise<string> {
    const { buyerAddress, sellerAddress, usdcAmount } = params;
    const bondId = this.bondIdOf(params.bondId);
    const usdc = this.usdcAsset();
    const bondAsset = this.assetFor(params.bondId);

    // El vendedor debe poder recibir USDC (trustline custodial, idempotente).
    await this.ensureUsdcTrustline(sellerAddress);

    const buyerAcc = await this.server.loadAccount(buyerAddress);
    const buyerHasBondTrust = buyerAcc.balances.some(
      (b: StellarBalance) => b.asset_code === bondAsset.getCode() && b.asset_issuer === bondAsset.getIssuer(),
    );

    const builder = new TransactionBuilder(buyerAcc, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE });
    if (!buyerHasBondTrust) {
      builder.addOperation(Operation.changeTrust({ asset: bondAsset, limit: '1' })); // source = comprador
    }
    builder.addOperation(Operation.payment({
      source: buyerAddress, destination: sellerAddress, asset: usdc, amount: usdcAmount,
    }));
    builder.addOperation(Operation.payment({
      source: sellerAddress, destination: buyerAddress, asset: bondAsset, amount: '1',
    }));
    const tx = builder.addMemo(Memo.text(`dvp:${bondId}`.slice(0, 28))).setTimeout(300).build();

    // Co-firma la op del bono con la llave custodial del vendedor.
    tx.sign(await this.wallets.keypairFor(sellerAddress));
    return tx.toXDR();
  }
}
