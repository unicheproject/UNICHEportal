<script setup lang="ts">
import { computed, watch } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";
import { storeToRefs } from "pinia";
import {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuPortal,
    DropdownMenuRoot,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "reka-ui";
import { ChevronDown, LogOut, Mail } from "lucide-vue-next";
import { useAuthStore } from "@/stores/auth";
import { useAuthzStore } from "@/stores/authz";
import { useInvitationsStore } from "@/stores/invitations";
import logoUrl from "@/assets/img/uniche-logo.png";

const route = useRoute();
const authStore = useAuthStore();
const authzStore = useAuthzStore();
const invitationsStore = useInvitationsStore();
const { profile, authenticated } = storeToRefs(authStore);
const { pending } = storeToRefs(invitationsStore);

// Load once per session so the header can show the pending-invitation count and the role line.
watch(
    authenticated,
    (isIn) => {
        if (!isIn) return;
        authzStore.load();
        invitationsStore.load();
    },
    { immediate: true },
);

const displayName = computed(
    () => profile.value?.name ?? profile.value?.email ?? "Account",
);

const initials = computed(() => {
    const parts = displayName.value.split(/[\s@.]+/).filter(Boolean);
    return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "·";
});

/** Plain-language summary of what the user is, for the account menu. */
const roleLine = computed(() => {
    const ctx = authzStore.context;
    if (!ctx) return null;
    if (ctx.platformAdmin) return "Platform administrator";
    const managed = ctx.managedOrganisations.length;
    if (managed)
        return managed === 1
            ? "Manager of 1 organisation"
            : `Manager of ${managed} organisations`;
    const projects = ctx.projectMemberships.length;
    if (projects)
        return projects === 1
            ? "Member of 1 project"
            : `Member of ${projects} projects`;
    return "No projects yet";
});

/**
 * Main sections. Active by path prefix so the section stays marked on nested pages (an
 * organisation's project is still "Organisations"); the routes themselves are flat.
 */
const sections = [
    { to: "/", label: "Dashboard", match: (p: string) => p === "/" },
    {
        to: "/orgs",
        label: "Organisations",
        match: (p: string) => p.startsWith("/orgs"),
    },
    {
        to: "/invitations",
        label: "Invitations",
        match: (p: string) =>
            p === "/invitations" || p.startsWith("/invitations/"),
    },
] as const;

const isActive = (match: (p: string) => boolean) => match(route.path);

const tabClass =
    "relative flex h-full shrink-0 items-center gap-2 px-3 text-[15px] font-semibold text-body transition-colors hover:text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-transparent focus-visible:-outline-offset-2";
const tabActive = "!text-primary after:!bg-primary";
</script>

<template>
    <div class="ambient" aria-hidden="true" />
    <div class="relative z-10 flex min-h-screen flex-col">
        <a
            href="#main"
            class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
        >
            Skip to content
        </a>

        <header class="sticky top-0 z-40 border-b bg-background">
            <div class="container flex h-16 items-center gap-6 md:h-[72px]">
                <!-- "UNICHE | Portal": every UNICHE app names itself in this corner. -->
                <RouterLink
                    to="/"
                    class="flex shrink-0 items-center gap-3"
                    aria-label="UNICHE Portal, home"
                >
                    <img
                        :src="logoUrl"
                        alt=""
                        class="h-7 w-auto md:h-8"
                        width="151"
                        height="32"
                    />
                    <span class="h-6 w-px bg-border" aria-hidden="true" />
                    <span
                        class="text-[15px] font-bold tracking-[-0.01em] text-foreground md:text-base"
                        >Portal</span
                    >
                </RouterLink>

                <nav
                    v-if="authenticated"
                    aria-label="Main"
                    class="hidden h-full md:flex"
                >
                    <RouterLink
                        v-for="s in sections"
                        :key="s.to"
                        :to="s.to"
                        :class="[tabClass, isActive(s.match) && tabActive]"
                        :aria-current="isActive(s.match) ? 'page' : undefined"
                    >
                        {{ s.label }}
                        <span
                            v-if="s.to === '/invitations' && pending.length"
                            class="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-white"
                            :aria-label="`${pending.length} pending`"
                        >
                            {{ pending.length }}
                        </span>
                    </RouterLink>
                </nav>

                <DropdownMenuRoot v-if="authenticated">
                    <DropdownMenuTrigger
                        class="group ml-auto flex items-center gap-2.5 py-1 pl-1 pr-2 transition-colors hover:bg-muted data-[state=open]:bg-muted"
                    >
                        <span
                            class="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-white"
                            aria-hidden="true"
                        >
                            {{ initials }}
                        </span>
                        <span
                            class="hidden max-w-[12rem] truncate text-[13px] font-semibold text-foreground sm:block"
                        >
                            {{ displayName }}
                        </span>
                        <span class="sr-only sm:hidden"
                            >Account menu for {{ displayName }}</span
                        >
                        <ChevronDown
                            class="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
                            aria-hidden="true"
                        />
                    </DropdownMenuTrigger>
                    <DropdownMenuPortal>
                        <DropdownMenuContent
                            align="end"
                            :side-offset="8"
                            class="z-50 w-72 bg-background p-1.5 shadow-md ring-1 ring-black/5"
                        >
                            <DropdownMenuLabel class="px-3 pb-3 pt-2">
                                <p
                                    class="truncate text-[13px] font-bold text-foreground"
                                >
                                    {{ profile?.name ?? "—" }}
                                </p>
                                <p
                                    class="truncate text-xs text-muted-foreground"
                                >
                                    {{ profile?.email ?? "—" }}
                                </p>
                                <p
                                    v-if="roleLine"
                                    class="mt-2 text-xs text-body"
                                >
                                    {{ roleLine }}
                                </p>
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator
                                class="mx-1.5 h-px bg-border"
                            />
                            <DropdownMenuItem as-child>
                                <RouterLink
                                    to="/invitations"
                                    class="mt-1 flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-sm font-semibold text-body outline-none data-[highlighted]:bg-muted data-[highlighted]:text-primary"
                                >
                                    <Mail class="h-4 w-4" aria-hidden="true" />
                                    Invitations
                                    <span
                                        v-if="pending.length"
                                        class="ml-auto text-xs font-bold text-primary"
                                    >
                                        {{ pending.length }} pending
                                    </span>
                                </RouterLink>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                class="flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-sm font-semibold text-body outline-none data-[highlighted]:bg-muted data-[highlighted]:text-primary"
                                @select="authStore.logout()"
                            >
                                <LogOut class="h-4 w-4" aria-hidden="true" />
                                Sign out
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenuPortal>
                </DropdownMenuRoot>
            </div>

            <!-- Narrow screens: the same tabs as a scrollable second row. -->
            <nav
                v-if="authenticated"
                aria-label="Main"
                class="flex h-12 overflow-x-auto border-t px-1 md:hidden"
            >
                <RouterLink
                    v-for="s in sections"
                    :key="s.to"
                    :to="s.to"
                    :class="[tabClass, isActive(s.match) && tabActive]"
                    :aria-current="isActive(s.match) ? 'page' : undefined"
                >
                    {{ s.label }}
                    <span
                        v-if="s.to === '/invitations' && pending.length"
                        class="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-white"
                        :aria-label="`${pending.length} pending`"
                    >
                        {{ pending.length }}
                    </span>
                </RouterLink>
            </nav>
        </header>

        <main id="main" class="container flex-1 py-8 md:py-12">
            <RouterView />
        </main>

        <footer class="container border-t py-6 text-xs text-muted-foreground">
            UNICHE is funded by the European Union under Grant Agreement
            n.&nbsp;101233650 and is part of the ECCCH initiative.
        </footer>
    </div>
</template>
