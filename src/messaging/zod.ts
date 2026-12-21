import { z } from 'zod';

// Extension pages forbid eval, which Zod's compiled parsers rely on.
z.config({ jitless: true });

export { z };
