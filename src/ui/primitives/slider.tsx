import { Slider as SliderPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/src/ui/cn';

/** Single-value slider. The label goes on the thumb, which is what receives focus. */
export function Slider({
  className,
  'aria-label': label,
  'aria-valuetext': valueText,
  ...props
}: ComponentProps<typeof SliderPrimitive.Root>) {
  return (
    <SliderPrimitive.Root
      className={cn('relative flex h-11 w-full touch-none items-center select-none', className)}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1 grow overflow-hidden rounded-sm bg-input">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={label}
        aria-valuetext={valueText}
        className="focus-ring block size-5 cursor-grab rounded-full border-2 border-primary bg-card active:cursor-grabbing"
      />
    </SliderPrimitive.Root>
  );
}
