import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/src/ui/cn';

const buttonVariants = cva(
  'focus-ring inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border px-4 font-medium whitespace-nowrap transition-[transform,background-color] duration-120 ease-out active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:active:scale-100 aria-pressed:border-input aria-pressed:bg-accent [&_svg]:size-[18px] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'border-primary bg-primary text-primary-foreground',
        outline: 'border-border bg-card can-hover:hover:bg-accent',
        ghost: 'border-transparent bg-transparent can-hover:hover:bg-accent',
      },
      size: { default: '', icon: 'w-11 px-0' },
    },
    defaultVariants: { variant: 'outline', size: 'default' },
  },
);

export function Button({
  className,
  variant,
  size,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return (
    <button type="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />
  );
}
