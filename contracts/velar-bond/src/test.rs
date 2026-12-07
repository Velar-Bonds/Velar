#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    BytesN, Env, String, Symbol,
};

fn setup() -> (Env, Address, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_700_000_000);

    let tse = Address::generate(&env);
    let party = Address::generate(&env);
    let buyer = Address::generate(&env);

    (env, tse, party, buyer)
}

fn init_args(env: &Env, party: &Address) -> InitArgs {
    InitArgs {
        party_id: String::from_str(env, "party-aurora-001"),
        party_owner: party.clone(),
        bond_id: String::from_str(env, "SOL-2026-018"),
        certificate_number: String::from_str(env, "CERT-2026-018"),
        series: String::from_str(env, "Serie A"),
        face_value: 5_000_000_i128,
        currency: Symbol::new(env, "CRC"),
        interest_rate_bps: 650_u32, // 6.50%
        issue_date: 1_700_000_000_u64,
        maturity_date: 1_731_536_000_u64,
        document_hash: BytesN::from_array(env, &[0xAB; 32]),
    }
}

/// Despliega el bono: el constructor lo inicializa en la misma operación.
fn init<'a>(env: &'a Env, tse: &Address, party: &Address) -> VelarBondClient<'a> {
    let contract_id = env.register(VelarBond, (tse.clone(), init_args(env, party)));
    VelarBondClient::new(env, &contract_id)
}

#[test]
fn initializes_with_all_fields() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    let d = c.details();
    assert_eq!(d.bond_id, String::from_str(&env, "SOL-2026-018"));
    assert_eq!(d.face_value, 5_000_000);
    assert_eq!(d.interest_rate_bps, 650);
    assert_eq!(d.current_owner, party);
    assert_eq!(d.status, Status::Active);
    assert_eq!(c.tse(), tse);
}


#[test]
fn owner_can_transfer_to_buyer() {
    let (env, tse, party, buyer) = setup();
    let c = init(&env, &tse, &party);

    c.transfer(&buyer);

    assert_eq!(c.current_owner(), buyer);
    assert_eq!(c.details().current_owner, buyer);
}

#[test]
#[should_panic(expected = "Error(Contract, #6)")] // Frozen
fn cannot_transfer_when_frozen() {
    let (env, tse, party, buyer) = setup();
    let c = init(&env, &tse, &party);

    c.freeze();
    c.transfer(&buyer);
}

#[test]
fn tse_can_freeze_and_unfreeze() {
    let (env, tse, party, buyer) = setup();
    let c = init(&env, &tse, &party);

    c.freeze();
    assert_eq!(c.status(), Status::Frozen);

    c.unfreeze();
    assert_eq!(c.status(), Status::Active);

    c.transfer(&buyer);
    assert_eq!(c.current_owner(), buyer);
}

#[test]
#[should_panic(expected = "Error(Contract, #7)")] // SameOwner
fn cannot_transfer_to_self() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);
    c.transfer(&party);
}

#[test]
fn owner_can_put_in_escrow_and_back_to_active() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    c.set_in_escrow();
    assert_eq!(c.status(), Status::InEscrow);

    c.set_active();
    assert_eq!(c.status(), Status::Active);
}

#[test]
fn second_owner_can_resell() {
    let (env, tse, party, buyer) = setup();
    let c = init(&env, &tse, &party);

    // party → buyer
    c.transfer(&buyer);

    // buyer → tercer comprador
    let third = Address::generate(&env);
    c.transfer(&third);

    assert_eq!(c.current_owner(), third);
}

/// An address that is NOT the current owner cannot transfer the bond.
/// The contract enforces ownership via `from.require_auth()`, so an
/// unauthorized caller fails with an authorization error (not a typed
/// Contract error). We drop all mocked auths after init so the owner's
/// signature is missing and the call panics.
#[test]
#[should_panic]
fn non_owner_cannot_transfer() {
    let (env, tse, party, buyer) = setup();
    let c = init(&env, &tse, &party);

    // Remove every mocked authorization: nobody is authorized now.
    env.mock_auths(&[]);

    // `party` (current owner) never signs, so require_auth() panics.
    c.transfer(&buyer);
}

/// Only the TSE can freeze the bond. `freeze` calls the internal
/// `require_tse` helper which loads the stored TSE address and calls
/// `require_auth()` on it, so without the TSE signature the call panics
/// with an authorization error.
#[test]
#[should_panic]
fn non_tse_cannot_freeze() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    env.mock_auths(&[]); // TSE no longer signs
    c.freeze();
}

/// Only the TSE can unfreeze the bond. Same authorization path as freeze.
#[test]
#[should_panic]
fn non_tse_cannot_unfreeze() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    c.freeze(); // valid TSE freeze
    env.mock_auths(&[]); // now drop the TSE signature
    c.unfreeze();
}

/// Unfreezing a bond that is not currently frozen is rejected with the
/// typed `InvalidStatus` (#5) error. Right after init the status is
/// Active, so unfreeze must fail.
#[test]
#[should_panic(expected = "Error(Contract, #5)")] // InvalidStatus
fn cannot_unfreeze_when_not_frozen() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    c.unfreeze();
}

/// Only the current owner can move the bond into escrow. `set_in_escrow`
/// enforces this via `current_owner.require_auth()`, so without the
/// owner's signature the call panics with an authorization error.
#[test]
#[should_panic]
fn non_owner_cannot_set_in_escrow() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    env.mock_auths(&[]); // owner no longer signs
    c.set_in_escrow();
}

/// Only the current owner can return the bond to active. Same
/// authorization path as set_in_escrow.
#[test]
#[should_panic]
fn non_owner_cannot_set_active() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    c.set_in_escrow(); // valid owner action
    env.mock_auths(&[]); // drop the owner's signature
    c.set_active();
}





/// All four read-only views return consistent state after initialization.
#[test]
fn views_return_initialized_state() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    assert_eq!(c.current_owner(), party);
    assert_eq!(c.status(), Status::Active);
    assert_eq!(c.tse(), tse);
    assert_eq!(c.details().current_owner, party);
}

/// El constructor exige la firma del TSE: sin ella, el despliegue falla.
#[test]
#[should_panic]
fn deploy_requires_tse_signature() {
    let env = Env::default();
    let tse = Address::generate(&env);
    let party = Address::generate(&env);
    env.register(VelarBond, (tse, init_args(&env, &party)));
}

/// El dueño no puede descongelar el bono con `set_active`: solo el TSE con `unfreeze`.
#[test]
#[should_panic(expected = "Error(Contract, #6)")] // Frozen
fn owner_cannot_unfreeze_with_set_active() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    c.freeze();
    c.set_active();
}

/// Un bono congelado no se puede publicar en escrow.
#[test]
#[should_panic(expected = "Error(Contract, #6)")] // Frozen
fn cannot_set_in_escrow_when_frozen() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    c.freeze();
    c.set_in_escrow();
}

/// Congelar un bono publicado y luego llamar `set_active` no lo libera.
#[test]
#[should_panic(expected = "Error(Contract, #6)")] // Frozen
fn frozen_bond_stays_frozen_after_escrow() {
    let (env, tse, party, buyer) = setup();
    let c = init(&env, &tse, &party);

    c.set_in_escrow();
    c.freeze();
    c.set_active();
    c.transfer(&buyer);
}

/// `set_in_escrow` solo aplica a bonos activos.
#[test]
#[should_panic(expected = "Error(Contract, #5)")] // InvalidStatus
fn cannot_set_in_escrow_twice() {
    let (env, tse, party, _) = setup();
    let c = init(&env, &tse, &party);

    c.set_in_escrow();
    c.set_in_escrow();
}
