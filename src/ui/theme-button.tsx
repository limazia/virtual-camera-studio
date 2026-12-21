import { Moon, Sun } from 'lucide-react';
import { Button } from './primitives/button';
import type { Theme } from './use-theme';

export function ThemeButton({
  dark,
  onChoose,
}: {
  dark: boolean;
  onChoose: (theme: Theme) => void;
}) {
  const Icon = dark ? Sun : Moon;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'}
      onClick={() => onChoose(dark ? 'light' : 'dark')}
    >
      <Icon aria-hidden />
    </Button>
  );
}
