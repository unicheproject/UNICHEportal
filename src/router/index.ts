import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import Dashboard from '@/views/Dashboard.vue'
import Login from '@/views/Login.vue'
import Organisations from '@/views/Organisations.vue'
import OrganisationDetail from '@/views/OrganisationDetail.vue'
import CreateOrganisation from '@/views/CreateOrganisation.vue'
import CreateProject from '@/views/CreateProject.vue'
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
      { path: '/login', name: 'login', component: Login, meta: { public: true } },
      { path: '/', name: 'dashboard', component: Dashboard },
      { path: '/orgs', name: 'organisations', component: Organisations },
      { path: '/orgs/new', name: 'organisation-new', component: CreateOrganisation },
      { path: '/orgs/:orgId', name: 'organisation', component: OrganisationDetail },
      {
        path: '/orgs/:orgId/projects/new',
        name: 'project-new',
        component: CreateProject,
      },
      // Must come after '/projects/new' so 'new' is not captured as a project id.
      {
        path: '/orgs/:orgId/projects/:projectId',
        name: 'project',
        component: ProjectDetail,
      },
      { path: '/invitations', name: 'invitations', component: Invitations },
      // Authenticated: the guard bounces an anonymous visitor to login, preserving ?token= so they
      // land back here after signing in (the token survives the OIDC redirect/URL cleanup).
      { path: '/invitations/accept', name: 'accept-invitation', component: AcceptInvitation },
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

  return router
}
