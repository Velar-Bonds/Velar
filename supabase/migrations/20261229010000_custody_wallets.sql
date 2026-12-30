-- Cuentas de custodia asistida: la API guarda y lee aquí las llaves de las cuentas
-- Stellar que crea para personas y partidos (WalletService).
-- Solo el backend (service_role) accede: RLS activo, sin políticas y sin permisos
-- para anon ni authenticated.
-- Idempotente: hay bases donde la tabla se creó a mano.

CREATE TABLE IF NOT EXISTS public.custody_wallets (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label      text NOT NULL,
  public_key text NOT NULL,
  secret     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Requerido por el upsert ON CONFLICT (public_key).
CREATE UNIQUE INDEX IF NOT EXISTS custody_wallets_public_key_key
  ON public.custody_wallets (public_key);

ALTER TABLE public.custody_wallets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.custody_wallets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custody_wallets TO service_role;
