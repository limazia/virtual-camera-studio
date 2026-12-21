import { RadioGroup } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/src/ui/cn';

/** One choice among a few, shown side by side. Arrow keys select, as in any radio group. */
export function ToggleGroup({ className, ...props }: ComponentProps<typeof RadioGroup.Root>) {
  return (
    <RadioGroup.Root
      className={cn(
        'grid auto-cols-fr grid-flow-col gap-0.5 rounded-md bg-accent p-0.5',
        className,
      )}
      {...props}
    />
  );
}

export function ToggleGroupItem({ className, ...props }: ComponentProps<typeof RadioGroup.Item>) {
  return (
    <RadioGroup.Item
      className={cn(
        'focus-ring min-h-11 cursor-pointer rounded-sm text-sm text-muted-foreground tabular-nums data-[state=checked]:bg-card data-[state=checked]:font-semibold data-[state=checked]:text-foreground data-[state=checked]:ring-1 data-[state=checked]:ring-input',
        className,
      )}
      {...props}
    />
  );
}
