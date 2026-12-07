import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';

const LIMITE = 5; // requisições
const JANELA = 10; // segundos

// Rate limit de janela fixa: INCR conta, EXPIRE zera a contagem depois da janela.
// Limitação conhecida: na virada da janela dá para fazer até 2x o limite em pouco tempo.
// A alternativa é a janela deslizante com Sorted Set (ZADD + ZREMRANGEBYSCORE).
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const res = ctx.switchToHttp().getResponse();
    // Na demo o usuário vem do header x-usuario; num sistema real viria do login (token).
    const header = req.headers['x-usuario'];
    const cliente = (Array.isArray(header) ? header[0] : header) || req.ip;
    const chave = `ratelimit:${cliente}`;

    // MULTI/EXEC: os dois comandos rodam juntos, sem nada no meio.
    const [[, total]] = (await this.redis
      .multi()
      .incr(chave)
      .expire(chave, JANELA, 'NX')
      .exec()) as [[null, number], [null, number]];

    res.setHeader('X-RateLimit-Restante', Math.max(LIMITE - total, 0));
    if (total > LIMITE) {
      throw new HttpException(
        { erro: 'Calma! Muitas requisições.', tenteEm: await this.redis.ttl(chave) },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
