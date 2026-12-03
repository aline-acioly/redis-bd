# Demo de Redis com NestJS

Projeto da parte prática do seminário. São quatro casos de uso reais, cada um num controller:

| Caso de uso | Rota | Estrutura / comando Redis |
|---|---|---|
| Cache de consulta lenta | `GET /produtos/:id` | String + `SET ... EX`, `GET`, `TTL` |
| Rate limit | `GET /cupom` | `INCR` + `EXPIRE` em `MULTI` |
| Ranking | `POST /ranking/:jogador?pontos=N`, `GET /ranking` | Sorted Set: `ZINCRBY`, `ZREVRANGE` |
| Notificação em tempo real | `POST /pedidos`, `GET /pedidos/stream` | Pub/Sub: `PUBLISH`, `SUBSCRIBE` |

Em `http://localhost:3000` fica um painel que mostra os pedidos e o ranking atualizando ao vivo.

Os slides da apresentação estão em [slides/redis-na-pratica.pptx](slides/redis-na-pratica.pptx).

## Como rodar

```bash
docker compose up -d      # sobe o Redis 8 na porta 6379
npm install
npm run build
npm start                 # http://localhost:3000
```

Se o Redis estiver em outro lugar: `REDIS_URL=redis://host:6379 npm start`.

## Roteiro da demo (copie e cole)

**Cache.** A primeira chamada demora 2s; a segunda volta em ~0ms.
```bash
curl localhost:3000/produtos/1
curl localhost:3000/produtos/1
```

**Rate limit.** 5 requisições a cada 10s por usuário; da 6ª em diante dá 429.
```bash
for i in $(seq 1 7); do curl -s -o /dev/null -w "%{http_code} " -H "x-usuario: ana" localhost:3000/cupom; done
```

**Ranking.** Deixe o painel aberto no navegador e rode:
```bash
curl -X POST "localhost:3000/ranking/Ana?pontos=30"
curl -X POST "localhost:3000/ranking/Bruno?pontos=50"
curl -X POST "localhost:3000/ranking/Ana?pontos=40"
curl localhost:3000/ranking
```

**Pub/Sub.** Com o painel aberto (pode abrir em duas abas):
```bash
curl -X POST localhost:3000/pedidos -H "content-type: application/json" -d '{"item":"Pastel","cliente":"Professor"}'
```

A parte do `redis-cli` está em [DEMO-CLI.md](DEMO-CLI.md).

## Estrutura

```
src/
  redis/redis.module.ts            cliente ioredis global
  cache/produtos.controller.ts     cache-aside
  rate-limit/rate-limit.guard.ts   guard de rate limit
  rate-limit/cupom.controller.ts   rota protegida pelo guard
  ranking/ranking.controller.ts    sorted set
  pedidos/pedidos.controller.ts    pub/sub + SSE
public/index.html                  painel ao vivo
```
