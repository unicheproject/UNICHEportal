import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import Dashboard from '@/views/Dashboard.vue'
import Login from '@/views/Login.vue'
import Organisations from '@/views/Organisations.vue'
import OrganisationDetail from '@/views/OrganisationDetail.vue'
import ProjectDetail from '@/views/ProjectDetail.vue'
import AcceptInvitation from '@/views/AcceptInvitation.vue'
import Invitations from '@/views/Invitations.vue'

// IMPORTANT: created via a factory, not at module load. createWebHistory() captures the current
// URL at creation time; if the router were created while the post-login OIDC fragment
// (#state=…&code=…) is still present, Vue Router would re-assert that polluted URL on mount —
// even after we strip it. main.ts calls this only after auth bootstrap has cleaned the URL.
export function createAppRouter() {
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      { path: '/login', name: 'login', component: Login, meta: { public: true, title: 'Sign in' } },
      { path: '/', name: 'dashboard', component: Dashboard, meta: { title: 'Dashboard' } },
      { path: '/orgs', name: 'organisations', component: Organisations, meta: { title: 'Organisations' } },
      // Creating happens in a dialog on the parent page; these links open it there.
      { path: '/orgs/new', redirect: { path: '/orgs', query: { create: '1' } } },
      { path: '/orgs/:orgId', name: 'organisation', component: OrganisationDetail, meta: { title: 'Organisation' } },
      {
        path: '/orgs/:orgId/projects/new',
        redirect: (to) => ({ path: `/orgs/${String(to.params.orgId)}`, query: { create: '1' } }),
      },
      // Must come after '/projects/new' so 'new' is not captured as a project id.
      {
        path: '/orgs/:orgId/projects/:projectId',
        name: 'project',
        component: ProjectDetail,
        meta: { title: 'Project' },
      },
      { path: '/invitations', name: 'invitations', component: Invitations, meta: { title: 'Invitations' } },
      // Authenticated: the guard bounces an anonymous visitor to login, preserving ?token= so they
      // land back here after signing in (the token survives the OIDC redirect/URL cleanup).
      {
        path: '/invitations/accept',
        name: 'accept-invitation',
        component: AcceptInvitation,
        meta: { title: 'Invitation' },
      },
    ],
  })

  // Guard: silent SSO is attempted once at startup (main.ts). If there is still no session,
  // non-public routes bounce the user to the IdP login.
  router.beforeEach((to) => {
    const authStore = useAuthStore()
    if (to.meta.public) {
      return true
    }
    if (!authStore.authenticated) {
      authStore.login(to.fullPath)
      return false
    }
    return true
  })

  // Browser tab names say which UNICHE app this is ("… · Portal · UNICHE"), so the Portal's tabs
  // can't be confused with an authoring tool's.
  router.afterEach((to) => {
    const title = typeof to.meta.title === 'string' ? to.meta.title : null
    document.title = title ? `${title} · Portal · UNICHE` : 'Portal · UNICHE'
  })

  return router
}
