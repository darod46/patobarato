import { fetchGuides } from '../../lib/guides-data'
import { buildLlmsTxt } from '../../lib/llms'
import { getSupabase } from '../../lib/supabase'
import { SITE_URL } from '../../lib/urls'

export const revalidate = 3600

/** /llms.txt (llmstxt.org): the site and its guides summarised for AI assistants. */
export async function GET(): Promise<Response> {
  // Without guides the summary still describes the site and its sections.
  const guides = await fetchGuides(getSupabase()).catch(() => [])
  return new Response(buildLlmsTxt(SITE_URL, guides), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  })
}
