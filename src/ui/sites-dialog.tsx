import { Globe } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { activeSites, KNOWN_SITES, toPattern } from '../shared/sites';
import { cn } from './cn';
import type { SiteAccess } from './hooks';
import { Button } from './primitives/button';
import { Dialog, DialogContent, DialogTrigger } from './primitives/dialog';
import { fieldClass } from './primitives/field';

/** Where the camera may appear. Each site is activated on its own, through the browser's prompt. */
export function SitesDialog({
  access,
  open,
  onOpenChange,
}: {
  access: SiteAccess;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const [address, setAddress] = useState('');
  const [invalid, setInvalid] = useState(false);
  const active = activeSites(access.origins ?? []);
  const others = active.filter(({ name }) => !KNOWN_SITES.some((site) => site.name === name));

  const add = (event: FormEvent) => {
    event.preventDefault();
    const pattern = toPattern(address);
    setInvalid(pattern === null);
    if (!pattern) return;
    setAddress('');
    void access.change(new URL(pattern).hostname, [pattern], true);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost">
          <Globe aria-hidden />
          Sites
        </Button>
      </DialogTrigger>
      <DialogContent title="Sites que podem usar a câmera">
        <ul className="flex flex-col">
          {[...KNOWN_SITES, ...others].map(({ name, origins }) => {
            const granted = active.find((site) => site.name === name)?.origins;
            return (
              <li key={name} className="flex min-h-13 items-center justify-between gap-3">
                <span className="min-w-0 truncate">{name}</span>
                <Button
                  aria-label={`${granted ? 'Desativar' : 'Ativar'} ${name}`}
                  disabled={!access.origins}
                  onClick={() => void access.change(name, granted ?? origins, !granted)}
                >
                  {granted ? 'Desativar' : 'Ativar'}
                </Button>
              </li>
            );
          })}
        </ul>
        <form onSubmit={add}>
          <label htmlFor={id} className="mb-1 block text-sm text-muted-foreground">
            Outro site
          </label>
          <div className="flex gap-2">
            <input
              id={id}
              className={cn(fieldClass, 'flex-1')}
              placeholder="Cole o endereço da chamada"
              value={address}
              aria-invalid={invalid}
              aria-describedby={`${id}-status`}
              onChange={(event) => {
                setAddress(event.target.value);
                setInvalid(false);
              }}
            />
            <Button type="submit" disabled={address.trim() === ''}>
              Ativar
            </Button>
          </div>
        </form>
        <p id={`${id}-status`} role="status" className="text-sm text-muted-foreground">
          {invalid
            ? 'Este endereço não serve. Use um site que comece com https://.'
            : (access.notice ??
              'O Chrome pede sua confirmação para cada site. A câmera não aparece nos outros.')}
        </p>
      </DialogContent>
    </Dialog>
  );
}
