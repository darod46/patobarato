-- Condiciones de los códigos ESBF/AEES de AliExpress según el correo de afiliados (Black Friday y Cyber Monday):
-- válidos del 19/11/2026 00:00 al 03/12/2026 23:59:59 (hora de España), pedidos enviados a España,
-- no válidos en productos virtuales ni acumulables con otras promociones.
-- Se insertaron el 2026-11-29 sin fecha de caducidad (source_id 4806, external_id = código).
update coupons
   set starts_at = '2026-11-18T23:00:00Z',
       expires_at = '2026-12-03T22:59:59Z',
       conditions = format(
         'Cupón de AliExpress: %s € de descuento en pedidos desde %s € enviados a España. No válido en productos virtuales ni acumulable con otras promociones.',
         trim_scale(discount_amount), trim_scale(min_purchase))
 where store = 'aliexpress'
   and code in ('ESBF02', 'AEES02', 'ESBF06', 'AEES06', 'ESBF10', 'AEES10', 'ESBF20', 'AEES20',
                'ESBF35', 'AEES35', 'ESBF50', 'AEES50', 'ESBF68', 'AEES68');
