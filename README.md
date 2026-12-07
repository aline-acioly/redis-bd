# Redis: banco de dados em memória, na prática

Projeto da parte prática do seminário **"In-Memory Database (Redis)"**. Uma API em NestJS
mostra os quatro usos mais comuns do Redis, e um painel ao vivo mostra o que acontece
*dentro* dele: memória, remoção de chaves e persistência em disco.

| Caso de uso | Rota | Estrutura / comando Redis |
|---|---|---|
| Cache de consulta lenta | `GET /produtos/:id`, `PUT /produtos/:id/preco` | String + `SET ... EX`, `GET`, `TTL`, `DEL` |
| Rate limit | `GET /cupom` | `INCR` + `EXPIRE` em `MULTI` |
| Ranking | `POST /ranking/:jogador?pontos=N`, `GET /ranking` | Sorted Set: `ZINCRBY`, `ZREVRANK`, `ZREVRANGE` |
| Notificação em tempo real | `POST /pedidos`, `GET /pedidos/stream` | Pub/Sub: `PUBLISH`, `SUBSCRIBE` |
| Redis por dentro | `GET /status` | `INFO`, `DBSIZE` |

Em `http://localhost:3000` fica o painel com os pedidos, o ranking e o quadro "Redis por dentro",
todos atualizando ao vivo.

Os slides da apresentação estão em [slides/seminario-in-memory-databases-redis.pdf](slides/seminario-in-memory-databases-redis.pdf).

## Por que "em memória" importa

- **Velocidade.** Os dados ficam na RAM, e ler da RAM leva nanossegundos, contra
  micro a milissegundos no disco. Por isso o Redis responde em menos de 1 ms.
- **E se desligar?** Há duas formas de persistir em disco, e aqui as duas estão ligadas
  ([docker-compose.yml](docker-compose.yml)):
  - **RDB (snapshot):** uma foto completa do banco de tempos em tempos (`--save 60 1000`).
  - **AOF (append-only file):** um log de cada escrita, com fsync a cada 1 segundo.
    No pior caso perde-se ~1 s de dados.
- **E se a memória acabar?** O limite é `--maxmemory 100mb`. Com `allkeys-lru`, quando
  enche, o Redis apaga as chaves usadas há mais tempo em vez de recusar escritas.

## Como rodar

```bash
docker compose up -d      # sobe o Redis 8 na porta 6379, com AOF e limite de memória
npm install
npm run build
npm start                 # http://localhost:3000
```

Se o Redis estiver em outro lugar: `REDIS_URL=redis://host:6379 npm start`.
Se ele cair durante a demo, o terminal da API avisa e o painel mostra "Redis fora do ar".

Para recomeçar do zero (apaga também os dados persistidos): `docker compose down -v`.

## Roteiro da demo (copie e cole)

**Cache.** A primeira chamada demora 2s; a segunda volta em ~0ms.
```bash
curl localhost:3000/produtos/1
curl localhost:3000/produtos/1
```

**Invalidação do cache.** Mudou o preço no banco? Apaga a cópia do cache para ninguém ver o valor velho.
```bash
curl -X PUT localhost:3000/produtos/1/preco -H "content-type: application/json" -d '{"preco":8}'
curl localhost:3000/produtos/1          # MISS de novo, já com o preço novo
```

**Cache negativo.** Um id que não existe também é lembrado por 10s, para não sobrecarregar o banco.
```bash
curl localhost:3000/produtos/99         # 2s, 404
curl localhost:3000/produtos/99         # ~0ms, 404 vindo do cache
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

**Persistência.** Os dados sobrevivem ao Redis ser derrubado:
```bash
docker compose down        # remove o container (o volume com o AOF fica)
docker compose up -d
curl localhost:3000/ranking   # o ranking continua lá
```

A parte do `redis-cli` (estruturas de dados, memória, persistência e benchmark)
está em [DEMO-CLI.md](DEMO-CLI.md).

## Estrutura

```
src/
  redis/redis.module.ts            cliente ioredis global, com logs de conexão
  cache/produtos.controller.ts     cache-aside, invalidação e cache negativo
  rate-limit/rate-limit.guard.ts   guard de rate limit
  rate-limit/cupom.controller.ts   rota protegida pelo guard
  ranking/ranking.controller.ts    sorted set
  pedidos/pedidos.controller.ts    pub/sub + SSE (uma assinatura compartilhada)
  status/status.controller.ts      INFO: memória, eviction e persistência
public/index.html                  painel ao vivo
docker-compose.yml                 Redis 8 com AOF, RDB e maxmemory
```
