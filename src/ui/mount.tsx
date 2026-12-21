import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { engine } from './engine-store';
import './theme.css';

export function mount(app: ReactNode): void {
  void engine.connect();
  createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode>{app}</StrictMode>);
}
