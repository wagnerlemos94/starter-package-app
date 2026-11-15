import type { NextApiRequest, NextApiResponse } from 'next';
import { getBackendUrl } from '../../../server/backend';

export const config = { api: { bodyParser: false, responseLimit: false } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const parts = req.query.path;
  if (!Array.isArray(parts) || parts.length === 0 || parts.some(
    (part) => !part || part === '.' || part === '..' || /[\\/\x00-\x1f]|%(?:2e|2f|5c)/i.test(part),
  )) {
    res.status(400).json({ status: 400, error: 'BAD_REQUEST', message: 'Caminho inválido.', errors: [] });
    return;
  }

  try {
    const url = new URL(`${getBackendUrl()}/${parts.map(encodeURIComponent).join('/')}`);
    url.search = new URL(req.url || '', 'http://internal').search;
    const headers = new Headers();
    // Não encaminhe cookies NextAuth, Host ou headers de proxy fornecidos pelo navegador.
    for (const name of ['authorization', 'content-type', 'accept', 'if-none-match', 'if-modified-since']) {
      const value = req.headers[name];
      if (typeof value === 'string') headers.set(name, value);
    }
    const method = req.method || 'GET';
    const upstream = await fetch(url, {
      method, headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : (req as unknown as BodyInit),
      ...({ duplex: 'half' } as object),
      redirect: 'manual',
      signal: AbortSignal.timeout(65_000),
    });
    // Redirecionamentos precisam de uma política específica do produto, sem expor o host interno.
    if (upstream.status >= 300 && upstream.status < 400 && upstream.status !== 304) {
      throw new Error('Redirecionamento inesperado da API.');
    }
    for (const name of ['content-type', 'content-disposition', 'retry-after', 'etag', 'last-modified', 'x-content-type-options']) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name, value);
    }
    res.status(upstream.status);
    if (method === 'HEAD' || upstream.status === 204 || upstream.status === 304) {
      res.end();
      return;
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    if (!upstream.headers.get('content-type')) res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', body.byteLength);
    res.end(body);
  } catch (error) {
    const status = error instanceof Error && error.name === 'TimeoutError' ? 504 : 502;
    res.status(status).json({
      status, error: status === 504 ? 'GATEWAY_TIMEOUT' : 'BAD_GATEWAY',
      message: 'Não foi possível acessar a API. Tente novamente.', errors: [],
    });
  }
}
