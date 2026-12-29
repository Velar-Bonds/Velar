'use client';

import { useState } from 'react';
import { TSEShell } from '../../../components/TSEShell';
import { ConnectWalletButton } from '../../../components/ConnectWalletButton';
import { WalletBalances } from '../../../components/WalletBalances';
import { notify } from '../../../components/Toast';
import { apiFetch, useSession, type Me } from '../../../lib/api';
import { shortKey, stellarExpert } from '../../../lib/stellar';

const errorMessage = (cause: unknown, fallback: string) => cause instanceof Error ? cause.message : fallback;

export default function TSEConfiguracionPage() {
  const { token, me, loading, error } = useSession();

  if (loading || !token || !me) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        {error
          ? <p role="alert" className="text-sm text-red-600">{error}</p>
          : <span role="status" aria-label="Cargando" className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />}
      </div>
    );
  }

  return (
    <TSEShell me={me}>
      <Content token={token} me={me} />
    </TSEShell>
  );
}

function Content({ token, me }: { token: string; me: Me }) {
  const [fullName, setFullName] = useState(me.full_name ?? '');
  const [linkedKey, setLinkedKey] = useState(me.stellar_public_key ?? null);
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiFetch(token, 'PATCH', '/users/me', { full_name: fullName.trim() });
      notify.ok('Cambios guardados');
    } catch (cause: unknown) {
      notify.err(errorMessage(cause, 'No se pudieron guardar los cambios'));
    } finally {
      setSaving(false);
    }
  }

  async function linkWallet(publicKey: string) {
    try {
      await apiFetch(token, 'PATCH', '/users/me/wallet', { publicKey });
      setLinkedKey(publicKey);
      notify.ok('Wallet vinculada a tu cuenta');
    } catch (cause: unknown) {
      notify.err(errorMessage(cause, 'No se pudo vincular la wallet'));
    }
  }

  const input = 'mt-1 w-full rounded-xl border border-outline-variant bg-surface px-4 py-2.5 text-sm text-on-surface outline-none focus:border-primary';

  return (
    <div className="mx-auto w-full max-w-[1100px] p-6 pb-16 md:p-10">
      <h1 className="text-3xl font-bold tracking-tight" style={{ fontFamily: 'Geist' }}>Configuración</h1>
      <p className="mt-1 text-on-surface-variant">Tu perfil y las wallets de tu cuenta.</p>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={save} className="glass-card space-y-4 rounded-2xl p-6">
          <h2 className="text-lg font-semibold">Perfil</h2>
          <label className="block text-sm">
            <span className="font-medium text-on-surface-variant">Nombre</span>
            <input required className={input} value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-on-surface-variant">Correo</span>
            <input className={`${input} opacity-60`} value={me.email} readOnly disabled />
          </label>
          <p className="text-sm text-on-surface-variant">Rol: <span className="font-semibold uppercase text-on-surface">{me.role}</span></p>
          <button type="submit" disabled={saving || !fullName.trim()} className="velar-primary-button rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-60">
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </form>

        <section className="glass-card space-y-4 rounded-2xl p-6">
          <h2 className="text-lg font-semibold">Cuenta Stellar administrada</h2>
          {me.stellar_wallet ? (
            <a href={stellarExpert.account(me.stellar_wallet)} target="_blank" rel="noopener noreferrer" className="mono-data inline-block text-sm text-primary hover:underline">
              {shortKey(me.stellar_wallet, 6)}
            </a>
          ) : (
            <p className="text-sm text-on-surface-variant">Todavía no tiene una cuenta asignada.</p>
          )}
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-on-surface-variant">Estado</dt><dd className="mt-1 font-medium">{me.stellar_wallet_status ?? 'pending'}</dd></div>
            <div><dt className="text-on-surface-variant">Red</dt><dd className="mt-1 font-medium">{me.stellar_network ?? 'testnet'}</dd></div>
          </dl>
          {me.stellar_wallet_error && <p className="text-sm text-red-600">{me.stellar_wallet_error}</p>}
        </section>

        <section className="glass-card space-y-4 rounded-2xl p-6 lg:col-span-2">
          <h2 className="text-lg font-semibold">Tu propia wallet</h2>
          <p className="text-sm text-on-surface-variant">Conectala para ver sus saldos en la red. Es opcional.</p>
          <ConnectWalletButton variant="full" linkedPublicKey={linkedKey} onUseInAccount={linkWallet} />
          <WalletBalances />
        </section>
      </div>
    </div>
  );
}
