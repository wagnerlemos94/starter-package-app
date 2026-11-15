import { afterEach, expect, it, vi } from 'vitest';
import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'node:http';
import { once } from 'node:events';
import type { NextApiRequest, NextApiResponse } from 'next';
import handler from '../pages/api/backend/[...path]';
import { getBackendUrl } from './backend';

const servers: Server[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

async function serve(listener: (req: IncomingMessage, res: ServerResponse) => void) {
  const server = createServer(listener);
  servers.push(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Servidor sem porta.');
  return `http://127.0.0.1:${address.port}`;
}

async function proxyServer() {
  return serve((req, res) => {
    const request = req as NextApiRequest;
    request.query = { path: new URL(req.url!, 'http://local').pathname.split('/').slice(3).map(decodeURIComponent) };
    const response = res as NextApiResponse;
    response.status = (status) => { res.statusCode = status; return response; };
    response.json = (body) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
    void handler(request, response);
  });
}

it('encaminha multipart sem alterar bytes, consulta e autenticação para o servidor configurado', async () => {
  let received!: { url?: string; headers: IncomingMessage['headers']; body: Buffer };
  const bytes = Buffer.from([0, 255, 137, 80, 78, 71]);
  const upstream = await serve(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    received = { url: req.url, headers: req.headers, body: Buffer.concat(chunks) };
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', 'attachment; filename="foto.png"');
    res.setHeader('Set-Cookie', 'nao-deve-sair=segredo');
    res.end(bytes);
  });
  vi.stubEnv('INTERNAL_API_URL', `${upstream}/api`);
  const proxy = await proxyServer();
  const raw = '--boundary\r\nContent-Disposition: form-data; name="descricao"\r\n\r\nOlá\r\n--boundary--\r\n';
  const response = await fetch(`${proxy}/api/backend/arquivos?page=0&size=20`, {
    method: 'POST', body: raw,
    headers: {
      Authorization: 'Bearer original', 'Content-Type': 'multipart/form-data; boundary=boundary',
      Cookie: 'next-auth=segredo', 'X-Forwarded-Host': 'outro-host.invalid',
    },
  });
  expect(response.status).toBe(200);
  expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
  expect(received.url).toBe('/api/arquivos?page=0&size=20');
  expect(received.body).toEqual(Buffer.from(raw));
  expect(received.headers.authorization).toBe('Bearer original');
  expect(received.headers['content-type']).toBe('multipart/form-data; boundary=boundary');
  expect(received.headers.cookie).toBeUndefined();
  expect(received.headers['x-forwarded-host']).toBeUndefined();
  expect(response.headers.get('set-cookie')).toBeNull();
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('content-disposition')).toContain('foto.png');
});

it('preserva erros da API e respostas sem corpo', async () => {
  const errorBody = { status: 403, error: 'FORBIDDEN', message: 'Sem permissão.', errorId: 'erro-123', errors: [] };
  const upstream = await serve((req, res) => {
    if (req.url === '/api/vazio') { res.statusCode = 204; res.end(); return; }
    if (req.url === '/api/cache') { res.statusCode = 304; res.setHeader('ETag', '"versao"'); res.end(); return; }
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Retry-After', '60');
    res.end(JSON.stringify(errorBody));
  });
  vi.stubEnv('INTERNAL_API_URL', `${upstream}/api`);
  const proxy = await proxyServer();
  const denied = await fetch(`${proxy}/api/backend/usuario`);
  expect(denied.status).toBe(403);
  expect(await denied.json()).toEqual(errorBody);
  expect(denied.headers.get('retry-after')).toBe('60');
  for (const [path, status] of [['vazio', 204], ['cache', 304]] as const) {
    const response = await fetch(`${proxy}/api/backend/${path}`);
    expect(response.status).toBe(status);
    expect(await response.text()).toBe('');
  }
});

function responseMock() {
  return { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), end: vi.fn(), json: vi.fn() };
}

it.each(['..', '.', 'a/b', 'a\\b', '%2e%2e', '%2F', '\n'])('recusa caminho inseguro %j antes de acessar a rede', async (path) => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const response = responseMock();
  await handler({ query: { path: [path] } } as unknown as NextApiRequest, response as unknown as NextApiResponse);
  expect(response.status).toHaveBeenCalledWith(400);
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each(['ftp://api.invalid', 'http://user:password@api.invalid', 'http://api.invalid?target=other'])('recusa configuração insegura %s', (baseUrl) => {
  vi.stubEnv('INTERNAL_API_URL', baseUrl);
  expect(() => getBackendUrl()).toThrow('Configure INTERNAL_API_URL');
});

it('não segue redirecionamentos nem revela o destino interno', async () => {
  vi.stubEnv('INTERNAL_API_URL', 'http://backend-interno/api');
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { Location: 'https://outro.invalid' } }));
  vi.stubGlobal('fetch', fetchMock);
  const response = responseMock();
  await handler({ query: { path: ['usuario'] }, headers: {}, method: 'GET' } as unknown as NextApiRequest, response as unknown as NextApiResponse);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][1].redirect).toBe('manual');
  expect(response.status).toHaveBeenCalledWith(502);
  expect(response.json.mock.calls[0][0].message).not.toContain('backend-interno');
});

it('retorna 504 padronizado em timeout', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('timeout', 'TimeoutError')));
  const response = responseMock();
  await handler({ query: { path: ['usuario'] }, headers: {}, method: 'GET' } as unknown as NextApiRequest, response as unknown as NextApiResponse);
  expect(response.status).toHaveBeenCalledWith(504);
  expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ status: 504, error: 'GATEWAY_TIMEOUT', errors: [] }));
});
