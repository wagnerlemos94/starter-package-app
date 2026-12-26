# Starter Package App

Aplicação web de referência para autenticação e administração de usuários, perfis e permissões. O projeto consome a [Starter Package API](https://github.com/wagnerlemos94/starter-package-api) e usa Next.js 16, React 19, TypeScript, Material UI, NextAuth, React Hook Form e Zod.

Repositórios relacionados:

- Aplicação web: https://github.com/wagnerlemos94/starter-package-app
- API: https://github.com/wagnerlemos94/starter-package-api

## Funcionalidades

- Login com CPF e senha.
- Sessão JWT gerenciada pelo NextAuth.
- Controle de acesso por recurso e operação.
- CRUD de usuários.
- CRUD de perfis e associação de permissões.
- Consulta de recursos e permissões fornecidos pela API.
- Componentes reutilizáveis para formulários, tabelas e modais.
- Edição do próprio nome e senha em “Minha conta”, pelo menu do usuário.

Os menus usam ícones Material compatíveis com cada ação: pessoas para Usuários, escudo para Perfis, laboratório para Exemplos, gerenciamento de conta para Minha conta e saída para Sair.

## Requisitos

- Node.js 24, conforme a imagem Docker
- npm
- Starter Package API acessível

## Configuração

Crie ou ajuste o arquivo `.env`:

```env
INTERNAL_API_URL=http://localhost:8085/api
NEXTAUTH_SECRET=substitua-por-um-segredo-forte
NEXTAUTH_URL=http://localhost:3000
```

| Variável | Escopo | Descrição |
|---|---|---|
| `INTERNAL_API_URL` | Somente servidor | URL da API acessível pelo Next.js, incluindo `/api`; padrão local `http://localhost:8085/api` |
| `NEXTAUTH_SECRET` | Servidor | Segredo usado para assinar e ler a sessão |
| `NEXTAUTH_URL` | Servidor | URL pública da aplicação; recomendada fora do desenvolvimento |

Use `.env.example` no desenvolvimento. Para produção, siga `.env.production.example` e injete os valores no servidor ao executar `npm start` após `npm run build`. Configure `NEXTAUTH_URL` com o endereço público HTTPS e `INTERNAL_API_URL` com o destino acessível pelo Next.js. Defina um segredo exclusivo. Com Compose, passe o arquivo preenchido com `docker compose --env-file .env.production up -d app`.

## Instalação e execução

```bash
npm install
npm run dev
```

Acesse http://localhost:3000.

| Comando | Finalidade |
|---|---|
| `npm run dev` | Inicia o servidor de desenvolvimento |
| `npm run build` | Gera a versão de produção |
| `npm run start` | Executa a versão compilada |
| `npm run lint` | Executa o ESLint |
| `npm run typecheck` | Verifica o TypeScript sem emitir arquivos |
| `npm test` | Executa os testes automatizados com Vitest |

## Docker

O Docker Compose publica a imagem de produção na porta `3005`:

```bash
docker compose up --build
```

Acesse http://localhost:3005. Para executar com hot reload, use `docker compose --profile dev up --build app-dev`. Os detalhes estão em `README.docker.md`.

## Integração com a API

O cliente HTTP está em `src/services/api.ts`. No navegador, caminhos relativos usam o proxy de mesma origem `/api/backend`; o servidor Next.js encaminha as chamadas para `INTERNAL_API_URL`:

```text
INTERNAL_API_URL=http://localhost:8085/api
caminho=usuario
URL no navegador=/api/backend/usuario
Destino no servidor=http://localhost:8085/api/usuario
```

Nas chamadas protegidas, o cliente obtém o `accessToken` da sessão assinada do NextAuth e o envia como Bearer token:

```http
Authorization: Bearer <token>
Content-Type: application/json
```

Quando uma chamada protegida recebe `401`, o cliente encerra a sessão e redireciona o usuário para o login. O token não é duplicado no `localStorage`.

O proxy preserva query string, bytes de JSON/multipart, respostas binárias, status e `ErrorResponse`. Encaminha apenas headers necessários; cookies NextAuth, `Host` e headers de proxy enviados pelo cliente não seguem para Spring. Caminhos com travessia são recusados e redirecionamentos do backend não são seguidos. O destino vem somente da configuração do servidor. `/api/auth` continua pertencendo ao NextAuth; o backend continua responsável pela autenticação e pelas permissões.

Login e atualização da sessão consultam a API diretamente no servidor. Para outras chamadas em rotas/SSR, use `getBackendUrl()` de `src/server/backend.ts` e informe `{ baseUrl: getBackendUrl() }` nas opções do cliente HTTP. Código do navegador não importa `src/server`. `NEXT_PUBLIC_BASE_URL` é aceito somente como fallback legado no servidor; migre para `INTERNAL_API_URL`, configurada em runtime sem reconstruir a imagem.

Falha de conexão retorna `502` e timeout do proxy retorna `504`, sem revelar a URL interna. O timeout do upstream é 65 segundos; o cliente mantém seus próprios prazos abaixo. As respostas não são armazenadas em cache pelo proxy. Downloads são lidos em memória; projetos com arquivos grandes devem adotar streaming e limites próprios.

As chamadas têm timeout padrão de 15 segundos quando autenticadas e 10 segundos quando públicas. Uploads usam 60 segundos. A leitura de sessão tem limite de 10 segundos e compartilha somente consultas simultâneas, sem manter um cache permanente de identidade. Cancelamento e timeout retornam `ApiResult` de falha com `status: 0` e mensagem específica.

```ts
const controller = new AbortController();
const response = await apiGet<Usuario>('usuario/me', true, {
  signal: controller.signal,
  timeoutMs: 20_000,
});
// Na desmontagem da tela ou mudança da consulta: controller.abort().
```

`apiGet` e `apiPost` recebem `authenticated = false` para endpoints públicos. `apiUpload<T>(path, formData, options?)` envia multipart com Bearer token e deixa o navegador definir o boundary. `apiBlob(path, options?)` retorna `ApiResult<Blob>`. PUT, DELETE, upload e download aceitam `options.authenticated = false`. As opções também permitem headers específicos e URL explícita para chamadas do servidor, preservando assinaturas e `ApiResult<T>`. Em falhas HTTP 5xx com `errorId`, a mensagem acrescenta o código para diagnóstico; o corpo original permanece em `body`.

## Autenticação

A tela envia `cpf` e `senha` ao NextAuth. O provedor de credenciais converte a senha para o contrato da API:

```json
{
  "cpf": "00000000000",
  "password": "sua-senha"
}
```

Endpoint consumido:

```http
POST /auth/login
```

Resposta esperada:

```json
{
  "token": "eyJhbGciOiJIUzI1NiJ9...",
  "expiresInToken": 86400000,
  "nome": "Nome do usuário",
  "username": "00000000000",
  "resource": {
    "USUARIO": ["VIEW", "CREATE", "UPDATE", "DELETE"],
    "PERFIL": ["VIEW", "CREATE"]
  }
}
```

O callback JWT guarda o usuário, o token da API, sua expiração e o mapa `resource` na sessão do NextAuth. Quando o prazo informado em `expiresInToken` termina, o proxy rejeita a sessão e o cliente realiza logout.

## Autorização

As permissões seguem o contrato da API:

- Recursos: `USUARIO`, `PERFIL`, `RECURSO` e `PERMISSOES`.
- Operações: `VIEW`, `CREATE`, `UPDATE` e `DELETE`.

O proxy protege atualmente:

| Página | Regra |
|---|---|
| `/usuario` | `USUARIO:VIEW` |
| `/usuario/formUsuario` | `USUARIO:CREATE` |
| `/usuario/formUsuario?id=<uuid>` | `USUARIO:UPDATE` |
| `/perfil` | `PERFIL:VIEW` |
| `/perfil/formPerfil` | `PERFIL:CREATE` |
| `/perfil/formPerfil?id=<uuid>` | `PERFIL:UPDATE` |

Usuários sem sessão são redirecionados para `/login`. Usuários sem a permissão exigida vão para `/nao-autorizado`, com `resource` e `permission` na URL.

Todas as páginas privadas exigem uma sessão válida. A matriz em `src/auth/route-permissions.ts` acrescenta a autorização por recurso e operação às rotas administrativas.

## Endpoints consumidos

| Domínio | Operações usadas pelo app |
|---|---|
| Login | `POST /auth/login` |
| Própria conta | `GET /usuario/me`, `PUT /usuario/me` |
| Usuários | `GET /usuario`, `GET /usuario/{id}`, `POST /usuario`, `PUT /usuario/{id}`, `DELETE /usuario/{id}` |
| Perfis | `GET /perfil`, `GET /perfil/{id}`, `POST /perfil`, `PUT /perfil/{id}`, `DELETE /perfil/{id}` |
| Recursos | `GET /recurso`, `GET /recurso/{id}` |
| Permissões | `GET /permissao`, `GET /permissao/{id}` |

No navegador, esses caminhos usam `/api/backend`; o servidor os encaminha para `INTERNAL_API_URL`.

O cliente HTTP em `src/services/api.ts` interpreta o contrato padronizado de erros da API. O resultado de falha contém `message`, `status`, `errorId` no corpo e a lista `errors`. No formulário de usuário, erros associados a campos são exibidos diretamente nos respectivos controles do React Hook Form.

## Paginação e contrato das listagens

Os hooks `useApiUsuario`, `useApiPerfil`, `useApiRecurso` e `useApiPermissao` usam o método `list` existente, com parâmetros opcionais:

```ts
const response = await list({ page: 0, size: 20 });
if (response.success) {
  const registros = response.data.content;
  const total = response.data.totalElements;
}
```

Sem parâmetros, `list()` usa a página 0 com 10 registros. O retorno é sempre `ApiResult<PageResponse<T>>`: o formato `success`, `data` e os campos de erro do cliente HTTP é preservado. `PageRequest` e `PageResponse` estão em `src/services/api.ts`; cada hook chama `apiGet` diretamente.

As tabelas de usuários e perfis consultam o servidor ao trocar de página ou de tamanho (10, 25 ou 50 registros). `DataTable` recebe `pagination` com a página, o tamanho, o total e os callbacks; nesse modo, exibe os registros recebidos sem aplicar um segundo recorte local. Respostas de consultas antigas são ignoradas e, se a página deixar de existir após uma exclusão, a listagem retorna à última página disponível. Sem `pagination`, a tabela mantém a paginação local.

Os formulários de usuário e perfil consultam apenas a primeira página com 20 registros para as opções de perfis, recursos e permissões. Eles não percorrem todas as páginas. Se um caso precisar de uma lista completa, implemente uma consulta sem paginação específica para esse caso.

Na edição de perfis, vínculos fora dessa página são preservados no envio. Selecionar/desmarcar todas as permissões afeta somente as opções carregadas. Falhas ao carregar o perfil ou suas opções bloqueiam o salvamento e mostram um aviso. A tela não oferece edição de recursos fora da página carregada.

`DataTable.action.render(row)` permite acrescentar ações específicas por registro. O consumidor deve autorizar essas ações; edição, status e exclusão padrão preservam suas checagens. A tabela oferece rolagem horizontal e rótulos de paginação em português.

Para projetos com fotos, `otimizarImagem(file)` tenta reduzir JPEG/PNG/WebP para até 1600 pixels no maior lado e WebP com qualidade 0,85; só usa o resultado se ficar menor. Falhas retornam o arquivo original. A validação de uploads deve continuar no servidor. Veja [padrões reutilizáveis](../docs/padroes-reutilizaveis.md) para adoção conforme o produto.

## Dashboard inicial

A página `/` consulta `GET /dashboard` quando a sessão possui `DASHBOARD:VIEW`. Exibe totais consolidados de usuários e perfis, distribuição por status, resumos por categoria e atalhos conforme as permissões. O botão **Atualizar dados** renova a consulta; falhas preservam os últimos indicadores com um aviso. Estados de carregamento, ausência de dados e falta de permissão são tratados sem usar dados fictícios.

A API precisa do recurso `DASHBOARD`, incluído na V1 de schemas novos (ou na V8 histórica), e o perfil deve receber `VIEW` para esse recurso. Faça login novamente após alterar permissões. A página inicial continua disponível para usuários autenticados sem essa permissão, mostrando somente os atalhos autorizados.

## Minha conta

No menu do nome do usuário, escolha **Minha conta** para abrir `/minha-conta`. A página exige uma sessão válida e pode ser usada mesmo sem permissões administrativas de usuários.

O formulário permite alterar o nome e a senha. CPF é somente leitura; perfil e status permanecem sob administração. Deixe a nova senha em branco para manter a senha atual. A troca de senha exige a senha atual e uma nova senha entre 8 e 72 caracteres.

O hook `useFormMinhaConta` usa `getCurrent` e `updateCurrent` de `useApiUsuario`, preservando `ApiResult<IUsuarioResponse>`. Após salvar, os campos de senha são limpos e a sessão NextAuth relê o nome na API para atualizar o cabeçalho. A atualização da sessão não aceita identidade nem permissões enviadas pelo navegador.

## Estrutura principal

```text
src/
├── auth/             # Recursos, permissões e regras por rota
├── components/       # Componentes genéricos
├── config/           # Identidade e configurações da aplicação
├── features/         # Estado e regras de apresentação por funcionalidade
├── hooks/api/        # Contratos e chamadas por domínio
├── layout/components/# Componentes de layout
├── pages/            # Páginas e rotas de API do Next.js
├── schemas/          # Validações Zod
├── services/         # Cliente HTTP e erros
└── proxy.ts          # Autenticação e autorização
```

## Contratos principais

Usuário:

```ts
interface IUsuarioRequest {
  id?: string;
  cpf: string;
  nome: string;
  perfilId: string;
  senha?: string;
  ativo: boolean;
}
```

A resposta de usuário usa `nome`, `ativo`, `perfil` (nome do perfil) e `perfilId` (UUID), além de `id` e `cpf`. Em `/usuario/me`, a atualização envia `nome`, `senha` e `senhaAtual`; as senhas são opcionais quando somente o nome muda. Estes contratos exigem a versão da API com a migration V7. O login mantém o campo `password` na chamada à API.

Perfil:

```ts
interface IPerfilRequest {
  id?: string;
  nome: string;
  descricao: string;
  ativo: boolean;
  perfilRecurso: Record<string, string[]>;
}
```

Em `perfilRecurso`, cada chave é o UUID de um recurso e seu valor é a lista de UUIDs das permissões atribuídas.

## Observações para produção

- Defina um `NEXTAUTH_SECRET` forte e exclusivo por ambiente.
- Configure `NEXTAUTH_URL` com a URL pública correta.
- Execute `npm run lint`, `npm test` e `npm run build` na integração contínua.
- Configure `INTERNAL_API_URL` na execução do Next.js; dentro de container, `localhost` aponta para o próprio frontend. Use o nome do serviço backend na rede ou o endereço acessível do host.

## Documentação da API

Payloads completos, respostas, erros HTTP e matriz de permissões estão no README do [starter-package-api](https://github.com/wagnerlemos94/starter-package-api).

## Identidade visual — Lemos Integra

O template usa azul `#245BFF`, grafite `#202631` e branco. Os tokens ficam em `src/layout/globalStyles/theme.ts`; `muiTheme.ts` aplica a mesma paleta aos componentes Material UI. Cores de sucesso, erro e aviso mantêm seu significado.

Nome, assinatura e caminhos dos logos ficam em `src/config/appConfig.ts`. Os SVGs de `public/brand/` são vetoriais, sem fontes externas. O componente `Brand` usa o logo aprovado no template; projetos com outro nome recebem símbolo e nome textual, até adicionarem seus próprios assets. Troque também o favicon ao personalizar a marca de um cliente.

Login responsivo, cabeçalho e menu usam grafite; ações e foco usam azul. A interface é clara independentemente da preferência de tema do sistema operacional.

## Upload de imagens

Use `CampoImagens` dentro de `FormComponent`. Mantenha o hook no formulário ou no hook da tela para conservar a seleção ao alternar a prévia.

```tsx
import { CampoImagens } from "@/components/CampoImagens";
import { useImagens } from "@/features/arquivo/useImagens";

// No hook da tela, com os valores e setters do formulário
const imagens = useImagens({
  nome: "capa",
  capa,
  alterarCapa: setCapa,
  galeria: { urls: fotos, alterar: setFotos },
});

// Dentro de FormComponent
<CampoImagens imagens={imagens} ocupado={salvando} />
```

Para um banner único, use `nome: "banner"` e omita `galeria`. A seleção aceita JPEG, PNG e WebP de até 5 MB por arquivo e até cinco fotos além da capa. Use `imagens.previa` apenas para exibição. Ao salvar, envie `imagens.capa`, as referências de galeria mantidas no formulário e os arquivos de `imagens.arquivos` pelo contrato do domínio. Não persista URLs `blob:`. Ao cancelar, desmonte o editor para liberar as prévias.

O componente não faz requisições. Implemente a integração HTTP em `src/hooks/api/<domínio>` conforme a API do projeto. O servidor deve validar permissões, formato e tamanho e preservar as imagens anteriores em caso de falha. Não inclua credenciais de armazenamento no navegador.
