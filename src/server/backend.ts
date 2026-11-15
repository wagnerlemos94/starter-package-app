/** Configuração exclusiva do servidor; nunca derive o destino de headers ou parâmetros do cliente. */
export function getBackendUrl(): string {
  const url = new URL(process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:8085/api');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Configure INTERNAL_API_URL com a URL HTTP(S) da API, sem credenciais, query ou fragmento.');
  }
  return url.toString().replace(/\/$/, '');
}
