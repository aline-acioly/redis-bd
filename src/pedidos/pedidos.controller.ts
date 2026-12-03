import { Body, Controller, Inject, MessageEvent, Post, Sse } from '@nestjs/common';
import Redis from 'ioredis';
import { Observable } from 'rxjs';
import { REDIS } from '../redis/redis.module';

const CANAL = 'pedidos';

// Pub/Sub: quem publica não sabe quem está ouvindo. Cada aba do navegador
// abre um SSE, e o servidor repassa o que chega no canal do Redis.
@Controller('pedidos')
export class PedidosController {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  @Post()
  async criar(@Body() body: { item?: string; cliente?: string }) {
    const pedido = {
      id: await this.redis.incr('pedido:proximo-id'),
      item: body.item ?? 'Coxinha',
      cliente: body.cliente ?? 'Anônimo',
      hora: new Date().toLocaleTimeString('pt-BR'),
    };
    const ouvintes = await this.redis.publish(CANAL, JSON.stringify(pedido));
    return { pedido, entregueParaOuvintes: ouvintes };
  }

  @Sse('stream')
  stream(): Observable<MessageEvent> {
    return new Observable((sub) => {
      const assinante = this.redis.duplicate(); // conexão só para SUBSCRIBE
      assinante.subscribe(CANAL);
      assinante.on('message', (_canal, msg) => sub.next({ data: JSON.parse(msg) }));
      return () => void assinante.quit();
    });
  }
}
