import { cva, type VariantProps } from 'class-variance-authority'

export { default as Badge } from './Badge.vue'
export { default as StatusBadge } from './StatusBadge.vue'

/**
 * Status/role badge: square, small tracked monospace caps like the public site's subheadings.
 * Semantic tints only; `deep` for a role the user holds.
 */
export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap px-2 py-1 font-mono text-2xs font-semibold uppercase leading-none tracking-[0.08em]',
  {
    variants: {
      variant: {
        neutral: 'bg-muted text-body ring-1 ring-inset ring-black/5',
        purple: 'bg-lila/[0.12] text-[#7b3fc4]',
        deep: 'bg-primary text-primary-foreground',
        success: 'bg-success/10 text-success',
        warning: 'bg-warning/10 text-warning',
        error: 'bg-destructive/10 text-destructive',
        info: 'bg-info/10 text-info',
      },
      dot: {
        true: "before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:bg-current before:content-['']",
        false: '',
      },
    },
    defaultVariants: { variant: 'neutral', dot: false },
  },
)

export type BadgeVariants = VariantProps<typeof badgeVariants>
