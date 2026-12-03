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

## 7. Bônus: ver o Redis trabalhando

Num terceiro terminal, rode `MONITOR` antes da parte 2. Cada requisição da API aparece ali como comandos Redis.
