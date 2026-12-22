import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../cn';
import { fieldClass } from './field';

/** Native select with its own arrow: Chrome draws the default one against the border. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <div className="relative w-full min-w-0">
      <select
        className={cn(
          fieldClass,
          'peer cursor-pointer appearance-none truncate pr-9 disabled:cursor-default disabled:opacity-50',
          className,
        )}
        {...props}
      />
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground peer-disabled:opacity-50"
      />
    </div>
  );
}
