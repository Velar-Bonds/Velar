import type { Metadata } from 'next';
import { LegalPage, LegalSection } from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'Política de privacidad | VELAR',
  description: 'Qué datos guarda VELAR, para qué los usa y qué queda público en la blockchain.',
};

export default function PrivacidadPage() {
  return (
    <LegalPage
      title="Política de privacidad"
      updatedAt="29 de diciembre de 2026"
      intro="Esta página explica qué datos guarda VELAR durante su etapa de prueba, para qué los usa y cuáles quedan a la vista de cualquier persona."
    >
      <LegalSection title="Qué datos guardamos">
        <ul className="list-disc space-y-2 pl-5">
          <li>De una persona: nombre, identificación, correo y, si los escribís, teléfono y dirección.</li>
          <li>De un partido: nombre, código, correo y, si los escribís, representante legal y cédula jurídica.</li>
          <li>De tu actividad: bonos, ofertas, pagos registrados, reportes y cambios en la cuenta.</li>
          <li>De Stellar: la dirección pública de tu cuenta y de la wallet que conectés.</li>
        </ul>
      </LegalSection>
      <LegalSection title="Para qué los usamos">
        <p>Para crear tu cuenta, mostrar quién tiene cada bono y mantener el registro de auditoría.</p>
      </LegalSection>
      <LegalSection title="Qué es público">
        <p>El explorador muestra, sin pedir cuenta, el nombre, el correo y la dirección de Stellar de quien tiene cada bono, y el nombre de quienes participaron en cada traspaso.</p>
        <p>Las transacciones quedan en la red de pruebas de Stellar. Cualquiera puede ver las direcciones, los bonos y las fechas, y VELAR no puede borrarlas.</p>
      </LegalSection>
      <LegalSection title="Dónde se guardan">
        <p>Las cuentas y los datos de la aplicación se guardan en Supabase. La página web se publica en Vercel.</p>
      </LegalSection>
      <LegalSection title="Qué se puede cambiar">
        <p>Podés corregir tu nombre desde Configuración. El registro de auditoría no se edita ni se borra, porque así se comprueba la historia de cada bono.</p>
        <p>Como es una prueba, evitá escribir datos que no querás compartir con el equipo del proyecto.</p>
      </LegalSection>
    </LegalPage>
  );
}
