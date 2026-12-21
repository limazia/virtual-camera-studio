import { Slider as SliderPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/src/ui/cn';

/**
 * Single-value slider that fills from zero, so a range around zero shows the direction. The label goes on the thumb, which is
 * what receives focus.
 */
export function Slider({
  className,
  'aria-label': label,
  'aria-valuetext': valueText,
  min = 0,
  max = 100,
  value = [min],
  ...props
}: ComponentProps<typeof SliderPrimitive.Root>) {
  const at = (amount: number) => ((amount - min) / (max - min)) * 100;
  const ends = [at(Math.max(min, 0)), at(value[0] ?? min)].sort((a, b) => a - b);
  const [start = 0, end = 0] = ends;
  return (
    <SliderPrimitive.Root
      className={cn('relative flex h-11 w-full touch-none items-center select-none', className)}
      min={min}
      max={max}
      value={value}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1 grow overflow-hidden rounded-sm bg-input">
        <span
          className="absolute h-full bg-primary"
          style={{ left: `${start}%`, right: `${100 - end}%` }}
        />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={label}
        aria-valuetext={valueText}
        className="focus-ring block size-5 cursor-grab rounded-full border-2 border-primary bg-card active:cursor-grabbing"
      />
    </SliderPrimitive.Root>
  );
}
