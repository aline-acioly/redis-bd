import { Controller, Get, Inject, Param } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';

// "Banco de dados" lento de mentira: cada consulta demora 2 segundos.
const PRODUTOS: Record<string, { nome: string; preco: number }> = {
  '1': { nome: 'Coxinha', preco: 7.5 },
  '2': { nome: 'Pastel de queijo', preco: 9 },
  '3': { nome: 'Caldo de cana', preco: 6 },
};

async function buscarNoBancoLento(id: string) {
  await new Promise((r) => setTimeout(r, 2000));
  return PRODUTOS[id] ?? null;
}

const TTL_SEGUNDOS = 30;

@Controller('produtos')
export class ProdutosController {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  // Padrão cache-aside: olha no Redis; se não tiver, busca no banco e guarda.
  @Get(':id')
  async buscar(@Param('id') id: string) {
    const inicio = Date.now();
    const chave = `produto:${id}`;

    const emCache = await this.redis.get(chave);
    if (emCache) {
      return {
        origem: 'CACHE (HIT)',
        ms: Date.now() - inicio,
        ttlRestante: await this.redis.ttl(chave),
        produto: JSON.parse(emCache),
      };
    }

    const produto = await buscarNoBancoLento(id);
    if (produto) {
      await this.redis.set(chave, JSON.stringify(produto), 'EX', TTL_SEGUNDOS);
    }
    return { origem: 'BANCO (MISS)', ms: Date.now() - inicio, produto };
  }
}
