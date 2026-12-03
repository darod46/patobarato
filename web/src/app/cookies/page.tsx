import { LegalLayout } from '../../components/LegalLayout'
import { CookiePreferences } from '../../components/consent/CookiePreferences'
import { legalMetadata } from '../../lib/seo'
import { FLAGS } from '../../lib/flags'

/** Static page: the year is fixed at build time, which is also when the texts were last reviewed. */
const YEAR = new Date().getUTCFullYear()

export const metadata = legalMetadata('Política de cookies', '/cookies', 'Las cookies que utiliza patobarato.com y cómo gestionarlas.')

export default function CookiesPage() {
  return (
    <LegalLayout title="Política de cookies" updated="3 de diciembre de 2026" year={YEAR}>
      <h2>Qué cookies usamos</h2>
      <p>
        patobarato.com utiliza cookies y almacenamiento técnicos, imprescindibles para que el sitio funcione
        (por ejemplo, para servir las páginas desde la caché del alojamiento) y para recordar tus elecciones
        sobre cookies. Solo si las aceptas, usa además cookies de analítica. No utilizamos cookies de publicidad.
      </p>
      <h2>Cookies de analítica</h2>
      <p>
        Si las aceptas, usamos Google Analytics, a través de Firebase (Google Ireland Limited), para saber
        cuántas personas visitan el sitio, qué páginas leen, desde dónde llegan y qué enlaces a tiendas
        pulsan, de forma agregada. Google
        Analytics instala las cookies <code>_ga</code> y <code>_ga_1Q64TCCR6F</code>, que distinguen visitas
        de un mismo navegador y duran hasta 2 años. Google puede tratar estos datos fuera del Espacio Económico
        Europeo con las garantías que indica en su política de privacidad. En general, si no las aceptas no se carga
        nada de Google Analytics. La excepción son las páginas resumidas de oferta que se abren desde
        Telegram (las direcciones que terminan en <code>?preview</code>): no muestran el aviso de cookies y
        cargan Google Analytics mientras no hayas respondido. Si has rechazado la analítica, tampoco se carga
        en ellas. Si retiras el consentimiento, dejamos de enviar datos y borramos esas cookies.
      </p>
      <h2>Cookies de terceros</h2>
      <p>
        {FLAGS.telegram ? 'Al pulsar un enlace hacia una tienda o hacia Telegram' : 'Al pulsar un enlace hacia una tienda'}, esos sitios pueden instalar sus propias cookies
        bajo sus condiciones. Los enlaces de afiliado permiten a la tienda atribuir la visita a PatoBarato;
        consulta la <a href="/afiliados">política de afiliación</a>.
      </p>
      <p>
        Las guías de neumáticos incluyen el buscador de Neumaticos.es a través de Awin, que usa cookies de
        seguimiento de afiliado en su propio dominio. Solo se carga si las aceptas, en el aviso de cookies o en
        la propia guía. Recordamos tu elección en tu navegador y puedes cambiarla aquí o con «Retirar
        consentimiento», debajo del buscador.
      </p>
      <h2>Cómo gestionarlas</h2>
      <p>Puedes aceptar o rechazar cada tipo de cookie por separado, y cambiar tu elección cuando quieras:</p>
      <CookiePreferences />
      <p>
        Puedes bloquear o eliminar las cookies desde la configuración de tu navegador. Hacerlo no afecta a la
        navegación por patobarato.com.
      </p>
      <p>Responsable: David Rodríguez, <a href="mailto:hola@patobarato.com">hola@patobarato.com</a>.</p>
    </LegalLayout>
  )
}
