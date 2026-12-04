import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

export const REDIS = 'REDIS';

const URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

// Cria um cliente com logs claros: se o Redis cair no meio da demo,
// o terminal mostra o motivo em vez de as requisições ficarem travadas em silêncio.
export function criarCliente(nome: string, falharSemConexao = true): Redis {
  const log = new Logger(`Redis:${nome}`);
  const cliente = new Redis(URL, {
    // Sem conexão, o comando falha na hora (vira 503) em vez de esperar numa fila.
    // O assinante usa a fila para conseguir se inscrever mesmo que o Redis suba depois da API.
    enableOfflineQueue: !falharSemConexao,
    maxRetriesPerRequest: falharSemConexao ? 2 : null, // null: espera o Redis voltar
  });
  let avisou = false;
  cliente.on('ready', () => {
    avisou = false;
    log.log(`conectado em ${URL}`);
  });
  cliente.on('error', (err) => {
    if (avisou) return; // evita encher o terminal enquanto tenta reconectar
    avisou = true;
    const motivo = err.message || (err as NodeJS.ErrnoException).code || err.name;
    log.error(`sem conexão com ${URL} (${motivo}). O Redis está rodando? Tente: docker compose up -d`);
  });
  return cliente;
}

// Um cliente "normal" para comandos. Pub/Sub precisa de conexão própria,
// porque uma conexão em modo SUBSCRIBE não aceita outros comandos.
@Global()
@Module({
  providers: [{ provide: REDIS, useFactory: () => criarCliente('comandos') }],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  async onApplicationShutdown() {
    await this.redis.quit();
  }
}
