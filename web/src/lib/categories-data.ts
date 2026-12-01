import type { SupabaseClient } from '@supabase/supabase-js'
import { listedCategories } from './categories'
import { fetchHashtagCounts } from './deals'
import { fetchPageCopies } from './page-copy'
import type { HashtagCount } from './types'

/** The categories with their own page (see listedCategories), most deals first: the listing chips and /categorias. */
export async function fetchCategories(client: SupabaseClient): Promise<HashtagCount[]> {
  const [tags, copies] = await Promise.all([fetchHashtagCounts(client), fetchPageCopies(client, 'category')])
  return listedCategories(tags, copies)
}
