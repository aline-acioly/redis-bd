# Parte 1 da prática: Redis no terminal (redis-cli)

Abra dois terminais com `redis-cli` (ou `docker compose exec redis redis-cli`).
Comece com `FLUSHALL` para limpar tudo.

## 1. Strings e TTL: a base de tudo

```
SET aluno:1:nome "Aline"
GET aluno:1:nome
SET codigo "482913" EX 15
TTL codigo                       # conta regressiva
GET codigo                       # depois de 15s → (nil)
INCR visitas:home
INCR visitas:home
INCRBY visitas:home 10
```

Ponto de fala: o INCR é atômico. Mil pessoas incrementando ao mesmo tempo não perdem nenhuma contagem.

## 2. Hash: um "objeto"

```
HSET usuario:42 nome "Aline" periodo 7
HGETALL usuario:42
HINCRBY usuario:42 periodo 1     # → 8
```

## 3. List: fila

```
RPUSH fila "doc1.pdf" "doc2.pdf"
LRANGE fila 0 -1
LPOP fila                        # → "doc1.pdf"
```

## 4. Set: conjunto sem repetição

```
SADD bd ana bruno carla
SADD teoria bruno carla diego
SADD bd ana                      # → 0, já existia
SINTER bd teoria                 # → bruno, carla (quem faz as duas)
```

## 5. Sorted Set: ranking

```
ZADD rk 120 ana 95 bruno
ZINCRBY rk 40 bruno              # → 135
ZREVRANGE rk 0 2 WITHSCORES      # → bruno 135, ana 120
```

## 6. Pub/Sub: dois terminais

Terminal A:
```
SUBSCRIBE avisos
```
Terminal B:
```
PUBLISH avisos "Seminário começando!"
```

## 7. Memória: onde os dados moram

```
MEMORY USAGE aluno:1:nome        # bytes que essa chave ocupa na RAM
INFO memory                      # used_memory_human, maxmemory_human, maxmemory_policy
CONFIG GET maxmemory*            # 100mb e allkeys-lru (vem do docker-compose.yml)
```

Ponto de fala: a RAM é rápida, mas é cara e limitada. Por isso o Redis precisa de uma regra para quando ela acabar.

## 8. Eviction: a memória encheu, e agora?

Reduza o limite de propósito, comece com a política "recusar" e encha o banco com 20 mil chaves:

```
CONFIG SET maxmemory 2mb
CONFIG SET maxmemory-policy noeviction
EVAL "for i=1,20000 do redis.call('SET','lixo:'..i,string.rep('x',100)) end" 0
DBSIZE                           # 20000: estourou o limite (o script roda inteiro)
SET mais "uma"                   # (error) OOM command not allowed when used memory > 'maxmemory'
```

Agora troque para a política de cache, "apagar as menos usadas":

```
CONFIG SET maxmemory-policy allkeys-lru
SET mais "uma"                   # OK: antes de gravar, o Redis liberou espaço
DBSIZE                           # bem menos que 20000
INFO stats                       # procure evicted_keys: quantas o Redis apagou
CONFIG SET maxmemory 100mb       # volta ao normal
FLUSHALL
```

Ponto de fala: com `noeviction` (o padrão sem configuração), o Redis recusa escritas com erro `OOM` e não perde nada,
o que faz sentido quando ele é o banco principal. Com `allkeys-lru` ele apaga as chaves usadas há mais tempo,
o ideal para cache. O LRU é **aproximado**: ele sorteia algumas chaves e apaga a mais antiga da amostra, economizando
memória e CPU. Faça essa parte **antes** da API, porque o limite vale para o banco inteiro e apagaria o ranking da demo.

## 9. Persistência: desligar não apaga tudo

```
SET seminario "Redis persiste!"
INFO persistence                 # aof_enabled:1, rdb_last_save_time
```

Num terminal comum (fora do redis-cli), derrube o Redis e suba de novo:

```bash
docker compose down
docker compose up -d
docker compose exec redis redis-cli GET seminario     # "Redis persiste!"
```

Para mostrar que o AOF é literalmente um log dos comandos:

```bash
docker compose exec redis sh -c 'tail -n 12 /data/appendonlydir/*.incr.aof'
```

Ponto de fala: **RDB** é uma foto do banco de tempos em tempos (arquivo compacto, recupera rápido, pode perder minutos).
**AOF** grava cada escrita num log com fsync a cada 1s (perde no máximo ~1s). Dá para usar os dois juntos, como aqui.

## 10. Quão rápido é?

```bash
docker compose exec redis redis-benchmark -q -n 100000 -t set,get
docker compose exec redis redis-benchmark -q -n 100000 -t set,get -P 16   # com pipeline
```

Ponto de fala: dezenas de milhares de operações por segundo numa conexão simples, e centenas de milhares com pipeline,
num notebook. Um único processo atende tudo, sem trava, porque tudo está na memória.

## Bônus: ver o Redis trabalhando

Num terceiro terminal, rode `MONITOR` antes da parte 2. Cada requisição da API aparece ali como comandos Redis.
