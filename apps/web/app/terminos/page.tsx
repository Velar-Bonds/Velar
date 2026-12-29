import type { Metadata } from 'next';
import { LegalPage, LegalSection } from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'Términos de uso | VELAR',
  description: 'Condiciones para usar VELAR durante su etapa de prueba en Stellar testnet.',
};

export default function TerminosPage() {
  return (
    <LegalPage
      title="Términos de uso"
      updatedAt="29 de diciembre de 2026"
      intro="VELAR está en etapa de prueba. Estos términos explican qué podés hacer en la plataforma y qué no tiene validez legal todavía."
    >
      <LegalSection title="Es un ambiente de prueba">
        <p>VELAR funciona en testnet, la red de pruebas de Stellar. Los bonos, los pagos y los saldos que ves no tienen valor económico.</p>
        <p>Nada de lo que hagás aquí compra, vende ni traspasa un bono político real. La red de pruebas se puede reiniciar y sus registros se pueden perder.</p>
      </LegalSection>
      <LegalSection title="Relación con las autoridades">
        <p>VELAR es un proyecto independiente. El rol del Tribunal Supremo de Elecciones dentro de la plataforma es una simulación y no representa una aprobación ni un acto oficial.</p>
      </LegalSection>
      <LegalSection title="Tu cuenta">
        <p>Usá datos propios y cuidá tu contraseña. No registrés a otra persona ni a un partido sin su permiso.</p>
        <p>Podemos suspender cuentas que afecten la prueba o a otras personas.</p>
      </LegalSection>
      <LegalSection title="Tu wallet">
        <p>VELAR crea una cuenta de Stellar en testnet y la administra por vos. También podés conectar tu propia wallet; en ese caso, vos sos responsable de sus llaves.</p>
        <p>No enviés fondos reales a ninguna dirección que aparezca en la plataforma.</p>
      </LegalSection>
      <LegalSection title="Sin garantías">
        <p>El servicio puede fallar, cambiar o dejar de estar disponible sin aviso. No lo usés para tomar decisiones legales ni financieras.</p>
      </LegalSection>
    </LegalPage>
  );
}
