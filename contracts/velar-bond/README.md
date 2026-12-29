# VELAR Bond — Soroban Smart Contract

Cada bono político emitido por el TSE es un contrato Soroban individual desplegado
en Stellar testnet. La cadena guarda la fuente de verdad: monto, fechas, dueño
actual, partido emisor, hash del documento y estado.

## Qué hace el contrato

Cada bono tiene su propio contrato con:

- `__constructor(tse, args)` — corre al desplegar, en la misma transacción; requiere la firma del TSE
- `transfer(to)` — el dueño actual transfiere el bono a otra wallet
- `freeze()` / `unfreeze()` — solo el TSE puede congelar/descongelar
- `set_in_escrow()` / `set_active()` — el dueño publica o retira del marketplace; no sirven sobre un bono congelado o cancelado
- `details()` — lectura pública de todos los atributos
- `current_owner()` — dueño actual on-chain
- `status()` — Active / InEscrow / Frozen / Sold / Cancelled

Eventos emitidos: `issued`, `transfer`, `frozen`, `unfrozen`, `inescrow`, `active`, `dochash`.

## Setup (una vez)

### 1. Instalar Rust

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustup target add wasm32-unknown-unknown
```

### 2. Instalar Stellar CLI

```bash
cargo install --locked stellar-cli@22.0.0
```

### 3. Configurar identidad testnet

```bash
stellar keys generate --global velar-deployer --network testnet
stellar keys fund velar-deployer --network testnet
```

## Compilar el contrato

```bash
cd contracts/velar-bond
stellar contract build
```

Genera `target/wasm32-unknown-unknown/release/velar_bond.wasm`.

## Correr los tests

```bash
cargo test
```

Los tests cubren inicialización, transferencia, congelamiento, permisos y reventa.

## Deploy a testnet

```bash
# Sube el WASM una sola vez. Devuelve un wasm_hash.
stellar contract upload \
  --wasm target/wasm32-unknown-unknown/release/velar_bond.wasm \
  --source velar-deployer \
  --network testnet

```

Después, cada nuevo bono se despliega como una **instancia** del contrato (no se vuelve a subir el WASM cada vez, solo se referencia el hash):

```bash
stellar contract deploy \
  --wasm-hash <hash> \
  --source velar-deployer \
  --network testnet
```

Eso devuelve el `contract_id` del bono nuevo.

## Costos en testnet

Gratis. En mainnet el deploy de un contrato cuesta ~1 XLM (~$0.10 USD) y cada
invocación ~0.001 XLM.
