import { Controller, Get, Inject, Param, Post, Query } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';

const CHAVE = 'ranking:quiz';

// Sorted Set: cada membro tem uma pontuação e o Redis mantém tudo ordenado.
@Controller('ranking')
export class RankingController {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  @Post(':jogador')
  async pontuar(@Param('jogador') jogador: string, @Query('pontos') pontos = '10') {
    const total = await this.redis.zincrby(CHAVE, Number(pontos), jogador);
    const posicao = await this.redis.zrevrank(CHAVE, jogador);
    return { jogador, total: Number(total), posicao: (posicao ?? 0) + 1 };
  }

  @Get()
  async top() {
    const bruto = await this.redis.zrevrange(CHAVE, 0, 4, 'WITHSCORES');
    const top = [];
    for (let i = 0; i < bruto.length; i += 2) {
      top.push({ posicao: i / 2 + 1, jogador: bruto[i], pontos: Number(bruto[i + 1]) });
    }
    return top;
  }
}
