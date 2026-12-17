import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * Open-state for a page's "create" dialog that can also be opened by link: `?create=1` opens it on
 * arrival (the old /orgs/new and /orgs/:id/projects/new URLs redirect here). The query flag is
 * removed straight away so a reload or Back doesn't reopen the dialog.
 */
export function useCreateQuery() {
  const route = useRoute()
  const router = useRouter()
  const open = ref(route.query.create === '1')
  if (open.value) router.replace({ query: { ...route.query, create: undefined } })
  return open
}
