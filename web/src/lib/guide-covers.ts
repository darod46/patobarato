/** Guides with an illustrated cover in `public/guias/<slug>.jpeg` (the duck with the product). */
export const GUIDE_COVER_SLUGS: ReadonlySet<string> = new Set([
  'afeitadoras-y-recortadoras-de-barba',
  'airpods-baratos',
  'altavoces-bluetooth-menos-50',
  'areneros-autolimpiables',
  'aspiradores-escoba-sin-cable-menos-200',
  'auriculares-inalambricos-menos-50',
  'barbacoas-y-planchas-electricas',
  'baterias-externas-power-bank',
  'cafeteras-capsulas-y-espresso-menos-150',
  'cajas-de-herramientas-para-casa',
  'calefactores-bajo-consumo',
  'calientamanos-recargables',
  'camaras-de-seguridad-y-timbres-inteligentes',
  'camaras-fotos-infantiles-menos-50',
  'cepillos-de-dientes-electricos',
  'chaquetas-esqui-baratas',
  'chaquetas-invierno-hombre',
  'cofres-perfume-regalo-menos-60',
  'como-elegir-neumaticos',
  'cortacespedes-y-robots-cortacesped',
  'cosmetica-coreana-menos-20',
  'depiladoras-ipl-y-cuidado-facial',
  'deshumidificadores-para-casa',
  'drones-menos-500',
  'equipo-senderismo-para-empezar',
  'freidoras-de-aire-de-cristal',
  'freidoras-de-aire-menos-100',
  'fuentes-de-agua-para-gatos',
  'gimnasio-en-casa-para-empezar',
  'juegos-de-cartas-menos-20',
  'juegos-de-mesa-familiares',
  'juegos-ps5-navidades-2026',
  'juegos-switch-2-navidades-2026',
  'juegos-xbox-navidades-2026',
  'juguetes-guerreras-kpop',
  'juguetes-mas-deseados-navidad-2026',
  'lego-para-adultos',
  'mandos-inalambricos-pc-y-consola',
  'mantas-electricas-y-calientacamas',
  'mini-pc-menos-400',
  'moldeadores-de-pelo',
  'monitores-27-teletrabajo',
  'moviles-menos-300',
  'munecas-para-regalar',
  'neumaticos-all-season',
  'neumaticos-furgoneta-215-65-r16c',
  'neumaticos-invierno',
  'neumaticos-suv-235-55-r18',
  'neumaticos-turismo-205-55-r16',
  'packs-nintendo-switch-2',
  'perfume-mujer-para-regalar',
  'piscinas-desmontables-y-depuradoras',
  'proyectores-para-casa',
  'que-grafica-comprar-1080p-1440p',
  'que-iphone-comprar-2027',
  'que-pala-de-padel-comprar',
  'relojes-gps-running-menos-200',
  'relojes-y-pulseras-de-actividad-menos-100',
  'robots-aspiradores-menos-300',
  'secadores-y-planchas-de-pelo-menos-80',
  'ssd-nvme-y-discos-externos',
  'tablets-menos-200',
  'taladros-atornilladores-bateria',
  'televisores-65-pulgadas',
  'televisores-menos-400',
  'termos-y-botellas-termicas',
  'ventiladores-silenciosos-verano',
  'zapatillas-impermeables-menos-60',
  'zapatillas-running-empezar-a-correr',
])

/** The illustrations share this cream background; cards that hold one use it so the drawing blends in. */
export const GUIDE_COVER_BG = '#f9e8bd'

export const GUIDE_COVER_WIDTH = 1376
export const GUIDE_COVER_HEIGHT = 768

export type GuideCover = { url: string; width: number; height: number; alt: string }

/** The cover of a guide, or null when it has none (new guides get one when the image lands in `public/guias`). */
export function guideCover(slug: string, title: string): GuideCover | null {
  if (!GUIDE_COVER_SLUGS.has(slug)) return null
  return {
    url: `/guias/${slug}.jpeg`,
    width: GUIDE_COVER_WIDTH,
    height: GUIDE_COVER_HEIGHT,
    alt: `El pato de PatoBarato con el producto de la guía: ${title}`,
  }
}
