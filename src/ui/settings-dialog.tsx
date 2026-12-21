import { Settings } from 'lucide-react';
import { useId } from 'react';
import { DEFAULT_SETTINGS } from '../shared/settings';
import { engine } from './engine-store';
import type { SiteAccess } from './hooks';
import { Button } from './primitives/button';
import { Dialog, DialogContent, DialogTrigger } from './primitives/dialog';
import { fieldClass } from './primitives/field';
import type { Theme } from './use-theme';

export function SettingsDialog({
  theme,
  onTheme,
  access,
}: {
  theme: Theme;
  onTheme: (theme: Theme) => void;
  access: SiteAccess;
}) {
  const id = useId();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Configurações">
          <Settings aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent title="Configurações">
        <div>
          <label htmlFor={id} className="mb-1 block text-sm text-muted-foreground">
            Tema
          </label>
          <select
            id={id}
            className={fieldClass}
            value={theme}
            onChange={(event) => onTheme(event.target.value as Theme)}
          >
            <option value="system">Do sistema</option>
            <option value="light">Claro</option>
            <option value="dark">Escuro</option>
          </select>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span>Acesso ao Meet</span>
            <Button
              disabled={access.meet === null}
              onClick={() => void access.change(!access.meet)}
            >
              {access.meet ? 'Desativar' : 'Ativar'}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            {access.notice ??
              'Ao desativar, o Meet pode voltar a usar sua webcam. Recarregue as abas do Meet para aplicar.'}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span>Saída e imagem</span>
          <Button onClick={() => engine.setSettings(DEFAULT_SETTINGS)}>Restaurar padrões</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
