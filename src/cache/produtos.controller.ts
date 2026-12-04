import { BadRequestException, Body, Controller, Get, Inject, NotFoundException, Param, Put } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';

// "Banco de dados" lento simulado: cada consulta demora 2 segundos,
// como uma consulta pesada num banco em disco ou uma API externa.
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
const TTL_NAO_EXISTE = 10; // "cache negativo": lembra que o id não existe
const NAO_EXISTE = '__nao_existe__';

@Controller('produtos')
export class ProdutosController {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  // Padrão cache-aside: olha no Redis; se não tiver, busca no banco e guarda com TTL.
  @Get(':id')
  async buscar(@Param('id') id: string) {
    const inicio = Date.now();
    const chave = `produto:${id}`;

    const emCache = await this.redis.get(chave);
    if (emCache !== null) {
      if (emCache === NAO_EXISTE) {
        throw new NotFoundException({ erro: 'Produto não existe', origem: 'CACHE (HIT)', ms: Date.now() - inicio });
      }
      return {
        origem: 'CACHE (HIT)',
        ms: Date.now() - inicio,
        ttlRestante: await this.redis.ttl(chave),
        produto: JSON.parse(emCache),
      };
    }

    const produto = await buscarNoBancoLento(id);
    if (!produto) {
      // Sem isso, cada pedido por um id inexistente iria direto ao banco lento.
      await this.redis.set(chave, NAO_EXISTE, 'EX', TTL_NAO_EXISTE);
      throw new NotFoundException({ erro: 'Produto não existe', origem: 'BANCO (MISS)', ms: Date.now() - inicio });
    }
    await this.redis.set(chave, JSON.stringify(produto), 'EX', TTL_SEGUNDOS);
    return { origem: 'BANCO (MISS)', ms: Date.now() - inicio, produto };
  }

  // Invalidação: quando o dado muda no banco, apaga a cópia do cache.
  // A próxima leitura busca o valor novo. Sem o DEL, o cliente veria o preço
  // antigo até o TTL expirar.
  @Put(':id/preco')
  async mudarPreco(@Param('id') id: string, @Body() body: { preco?: unknown }) {
    const produto = PRODUTOS[id];
    if (!produto) throw new NotFoundException({ erro: 'Produto não existe' });
    const preco = Number(body?.preco);
    if (!Number.isFinite(preco) || preco < 0) {
      throw new BadRequestException({ erro: '"preco" precisa ser um número >= 0' });
    }
    produto.preco = preco;
    const removidas = await this.redis.del(`produto:${id}`);
    return { produto, cacheInvalidado: removidas === 1 };
  }
}
