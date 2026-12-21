import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const page = new URL('./index.html', import.meta.url);

/** Same restrictions Google Meet sends, so the camera is tested under them. */
const MEET_POLICIES = [
  "require-trusted-types-for 'script'",
  "script-src 'nonce-test-page' 'unsafe-inline' 'unsafe-eval' 'strict-dynamic' https: http:;object-src 'none';base-uri 'self'",
];

createServer(async (_request, response) => {
  response.setHeader('content-type', 'text/html; charset=utf-8');
  response.setHeader('content-security-policy', MEET_POLICIES);
  response.end(await readFile(page));
}).listen(4599, 'localhost', () => {
  console.log('Página de testes em http://localhost:4599');
});
