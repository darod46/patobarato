import { LegalLayout } from '../../components/LegalLayout'
import { legalMetadata } from '../../lib/seo'
import { FLAGS } from '../../lib/flags'

/** Static page: the year is fixed at build time, which is also when the texts were last reviewed. */
const YEAR = new Date().getUTCFullYear()

export const metadata = legalMetadata('Política de privacidad', '/privacidad', 'Qué datos trata patobarato.com y con qué finalidad.', {
  noindex: true,
})

export default function PrivacidadPage() {
  return (
    <LegalLayout title="Política de privacidad" updated="3 de diciembre de 2026" year={YEAR}>
      <h2>Responsable</h2>
      <p>El responsable del tratamiento es David Rodríguez, NIF 46456500L, Carrer Canigó, 15, 08901 L'Hospitalet de Llobregat (Barcelona), correo <a href="mailto:hola@patobarato.com">hola@patobarato.com</a>.</p>
      <h2>Qué datos tratamos</h2>
      <p>
        Navegar por patobarato.com no requiere registro ni facilitar datos personales. El sitio no tiene
        formularios ni cuentas de usuario. El proveedor de alojamiento (Vercel) registra de forma automática
        datos técnicos de las conexiones (dirección IP, navegador, páginas visitadas) con la única finalidad
        de prestar el servicio, garantizar su seguridad y obtener estadísticas agregadas. También mide, sin
        cookies, la velocidad de carga de las páginas (Vercel Speed Insights), de forma agregada y sin datos
        que te identifiquen.
        {FLAGS.telegram && ' Contamos los clics en los botones de Telegram (botón y página) sin guardar ningún dato que te identifique.'}
      </p>
      {FLAGS.telegram && (
        <>
          <h2>Telegram</h2>
          <p>
            El canal de Telegram de PatoBarato es un servicio de Telegram. Al unirte, tus datos los trata Telegram
            conforme a su propia política de privacidad; PatoBarato no recibe datos personales de los miembros del canal.
          </p>
        </>
      )}
      <h2>Analítica</h2>
      <p>
        Si aceptas las cookies de analítica, usamos Google Analytics (a través de Firebase, servicio de
        Google Ireland Limited) para obtener estadísticas agregadas de uso: páginas visitadas, origen de la
        visita, tipo de dispositivo, ubicación aproximada y en qué enlaces a tiendas se pulsa. La base legal es tu consentimiento, que puedes
        retirar en cualquier momento en la <a href="/cookies">política de cookies</a>. En las páginas resumidas
        de oferta que se abren desde Telegram, Google Analytics se carga mientras no hayas respondido al aviso,
        salvo que hayas rechazado la analítica. Google actúa como
        encargado del tratamiento y puede tratar datos fuera del Espacio Económico Europeo con las garantías
        adecuadas. No usamos estos datos para identificarte ni para publicidad.
      </p>
      <h2>Tiendas y enlaces de afiliado</h2>
      <p>
        Al pulsar un enlace a una tienda, la tienda y su programa de afiliados pueden registrar que la visita
        procede de PatoBarato mediante cookies propias de esos sitios. PatoBarato no recibe datos que te
        identifiquen, solo información agregada sobre comisiones.
      </p>
      <p>
        Las guías de neumáticos incluyen el buscador de Neumaticos.es, servido por Awin. Si aceptas cargarlo,
        tu navegador se conecta a Awin, que recibe los datos técnicos de la conexión (dirección IP, navegador)
        y establece sus cookies de afiliado. Mientras no lo aceptes, no se envía nada a Awin.
      </p>
      <h2>Tus derechos</h2>
      <p>
        Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad
        escribiendo a <a href="mailto:hola@patobarato.com">hola@patobarato.com</a>. También puedes reclamar ante la Agencia Española de Protección de Datos
        (aepd.es).
      </p>
    </LegalLayout>
  )
}
