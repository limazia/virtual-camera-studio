import { Switch as SwitchPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../cn';

/** The area that takes the click is larger than the drawing. */
export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'group focus-ring grid size-11 shrink-0 cursor-pointer place-items-center rounded-md',
        className,
      )}
      {...props}
    >
      <span className="flex h-[22px] w-[38px] items-center rounded-full border border-input bg-card px-[3px] transition-colors duration-120 group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary">
        <SwitchPrimitive.Thumb className="size-3.5 rounded-full bg-input transition-[transform,background-color] duration-120 ease-out data-[state=checked]:translate-x-4 data-[state=checked]:bg-primary-foreground motion-reduce:transition-none" />
      </span>
    </SwitchPrimitive.Root>
  );
}
