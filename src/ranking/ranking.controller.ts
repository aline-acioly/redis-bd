import { BadRequestException, Controller, Get, Inject, Param, Post, Query } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';

const CHAVE = 'ranking:quiz';

// Sorted Set: cada membro tem uma pontuação e o Redis mantém tudo ordenado.
// Inserir e consultar a posição custam O(log N), mesmo com milhões de jogadores.
@Controller('ranking')
export class RankingController {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  @Post(':jogador')
  async pontuar(@Param('jogador') jogador: string, @Query('pontos') pontos = '10') {
    const valor = Number(pontos);
    if (!Number.isFinite(valor)) {
      throw new BadRequestException({ erro: '"pontos" precisa ser um número.' });
    }
    if (jogador.length > 40) {
      throw new BadRequestException({ erro: 'Nome do jogador muito longo (máx. 40).' });
    }

    // MULTI: soma e consulta a posição na mesma transação.
    const [[, total], [, posicao]] = (await this.redis
      .multi()
      .zincrby(CHAVE, valor, jogador)
      .zrevrank(CHAVE, jogador)
      .exec()) as [[null, string], [null, number]];

    return { jogador, total: Number(total), posicao: posicao + 1 };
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
