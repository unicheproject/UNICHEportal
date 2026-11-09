import { cva, type VariantProps } from 'class-variance-authority'

export { default as Button } from './Button.vue'

/**
 * Button styling, following the public site (uniche-eccch.eu): square, sentence case, solid
 * uniche-violet for actions. Shared so non-`<button>` elements (e.g. RouterLink) can look like one:
 *   <RouterLink :class="buttonVariants({ variant: 'outline' })">…</RouterLink>
 *
 * - `primary`: the main action of a screen (one per screen).
 * - `default`: other confirming actions (save, add, accept).
 * - `outline`: secondary actions, white with a violet hairline ring.
 * - `ghost`: low-emphasis actions such as Cancel.
 * - `destructive`: solid error colour; only inside a confirmation step.
 * - `destructive-outline`: the entry point to a destructive flow (opens the confirm dialog).
 */
export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-semibold transition-[background-color,color,box-shadow] duration-150 ease-out disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:ring-0 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover',
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover',
        outline: 'bg-background text-foreground shadow-xs ring-1 ring-inset ring-primary/85 hover:bg-muted',
        ghost: 'bg-transparent text-primary hover:bg-muted',
        destructive: 'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90',
        'destructive-outline':
          'bg-background text-destructive ring-1 ring-inset ring-destructive/50 hover:bg-destructive/5 hover:ring-destructive',
      },
      size: {
        default: 'h-11 px-5 text-sm',
        sm: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export type ButtonVariants = VariantProps<typeof buttonVariants>
