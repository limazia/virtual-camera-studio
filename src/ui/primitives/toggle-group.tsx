import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/src/ui/cn';

/** One choice among a few. Exactly one item is always selected. */
export function ToggleGroup({
  className,
  onValueChange,
  ...props
}: Omit<ComponentProps<typeof ToggleGroupPrimitive.Root>, 'type' | 'value' | 'onValueChange'> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      onValueChange={(value: string) => value && onValueChange(value)}
      className={cn(
        'grid auto-cols-fr grid-flow-col gap-0.5 rounded-md bg-accent p-0.5',
        className,
      )}
      {...(props as object)}
    />
  );
}

export function ToggleGroupItem({
  className,
  ...props
}: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      className={cn(
        'focus-ring min-h-11 cursor-pointer rounded-sm text-muted-foreground tabular-nums data-[state=on]:bg-card data-[state=on]:font-semibold data-[state=on]:text-foreground data-[state=on]:ring-1 data-[state=on]:ring-input',
        className,
      )}
      {...props}
    />
  );
}
