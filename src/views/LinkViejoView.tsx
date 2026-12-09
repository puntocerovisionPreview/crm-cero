/**
 * Los portales viejos del estudio (/alumno y /panel) quedaron obsoletos (Juan, 09/12/2026).
 * Quien entra con un link viejo ve este aviso y va al portal nuevo, donde entra con su cuenta de Google.
 * El código viejo (StudentPortalView, ClientPanelView) sigue en el repo, sin uso.
 */
export function LinkViejoView() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F6F3EE', color: '#191B20', fontFamily: 'Inter, system-ui, sans-serif', padding: 24 }}>
      <div style={{ maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.1em' }}>.CERO</span>
        <h1 style={{ margin: 0, fontSize: 26, lineHeight: 1.2 }}>Este link ya no se usa</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: '#3F4148' }}>
          Ahora todo lo tuyo está en tu portal: entrás con tu cuenta de Google y ves qué te toca, nuestras entregas y las reuniones.
        </p>
        <a href="/portal" style={{ alignSelf: 'flex-start', padding: '12px 18px', borderRadius: 12, background: '#191B20', color: '#fff', textDecoration: 'none', fontWeight: 600 }}>
          Ir a mi portal
        </a>
        <p style={{ margin: 0, fontSize: 13, color: '#5F6269' }}>Si no podés entrar, escribinos por WhatsApp.</p>
      </div>
    </main>
  );
}
