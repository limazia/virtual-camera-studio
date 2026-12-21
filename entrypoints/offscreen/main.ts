import { browser } from 'wxt/browser';
import { Engine } from '@/src/engine/engine';

const engine = new Engine(location.origin);
browser.runtime.onConnect.addListener((port) => engine.connect(port));
