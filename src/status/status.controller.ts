import { Controller, Get, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';

// Lê o comando INFO, o "painel de instrumentos" do Redis, e devolve os números
// que mostram que ele é um banco em memória: quanto de RAM usa, qual o limite,
// o que faz quando enche e como persiste em disco.
@Controller('status')
export class StatusController {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  @Get()
  async status() {
    const [info, chaves] = await Promise.all([this.redis.info(), this.redis.dbsize()]);
    const campo: Record<string, string> = {};
    for (const linha of info.split('\r\n')) {
      const i = linha.indexOf(':');
      if (i > 0 && !linha.startsWith('#')) campo[linha.slice(0, i)] = linha.slice(i + 1);
    }
    const n = (k: string) => Number(campo[k] ?? 0);
    const hits = n('keyspace_hits');
    const misses = n('keyspace_misses');

    return {
      versao: campo.redis_version,
      chaves,
      memoria: {
        usada: campo.used_memory_human,
        limite: n('maxmemory') ? campo.maxmemory_human : 'sem limite',
        politica: campo.maxmemory_policy,
        chavesRemovidasPorFaltaDeMemoria: n('evicted_keys'),
        chavesExpiradasPorTTL: n('expired_keys'),
      },
      persistencia: {
        aof: campo.aof_enabled === '1' ? 'ligado' : 'desligado',
        ultimoSnapshotRdb: n('rdb_last_save_time')
          ? new Date(n('rdb_last_save_time') * 1000).toLocaleTimeString('pt-BR')
          : null,
        alteracoesDesdeUltimoSnapshot: n('rdb_changes_since_last_save'),
      },
      desempenho: {
        comandosPorSegundo: n('instantaneous_ops_per_sec'),
        totalDeComandos: n('total_commands_processed'),
        taxaDeAcertoDoCache: hits + misses ? `${Math.round((hits / (hits + misses)) * 100)}%` : '-',
      },
    };
  }
}
