# Execução com Docker

## Produção

Defina `NEXTAUTH_SECRET` no arquivo `.env` e execute:

```bash
docker compose up --build app
```

A aplicação estará disponível em `http://localhost:3005`. A imagem executa o build em múltiplos estágios e inicia o Next.js com `npm run start`.

Para informar a URL privada da API na execução, sem reconstruir a imagem:

```bash
INTERNAL_API_URL=https://api.exemplo.com/api docker compose up --build app
```

O Compose usa `http://host.docker.internal:8085/api` por padrão, para Docker Desktop. Em uma rede com backend próprio, informe o nome desse serviço. Em Linux, configure uma rota de host apropriada se precisar acessar uma API no host. `localhost:8085` dentro do container aponta para o próprio frontend. O navegador consulta `/api/backend`, e `/api/auth` permanece com NextAuth. A variável `NEXT_PUBLIC_BASE_URL` não é mais um argumento de build.

## Desenvolvimento

O perfil de desenvolvimento utiliza bind mount e hot reload:

```bash
docker compose --profile dev up --build app-dev
```

A aplicação estará disponível em `http://localhost:3000`.

As variáveis aceitas estão documentadas em `.env.example`.
