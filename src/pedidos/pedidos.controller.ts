import {
  Body,
  Controller,
  Inject,
  MessageEvent,
  OnModuleDestroy,
  OnModuleInit,
  Post,
  Sse,
} from '@nestjs/common';
import Redis from 'ioredis';
import { Observable, Subject, map } from 'rxjs';
import { REDIS, criarCliente } from '../redis/redis.module';

const CANAL = 'pedidos';

// Pub/Sub: quem publica não sabe quem está ouvindo.
// O servidor mantém UMA conexão assinando o canal e repassa cada mensagem
// para todas as abas abertas via SSE (Server-Sent Events).
@Controller('pedidos')
export class PedidosController implements OnModuleInit, OnModuleDestroy {
  private assinante: Redis;
  private readonly mensagens = new Subject<string>();

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onModuleInit() {
    this.assinante = criarCliente('assinante', false);
    this.assinante.on('message', (_canal, msg) => this.mensagens.next(msg));
    // Sem await: se o Redis ainda não subiu, a API inicia mesmo assim e a
    // inscrição acontece quando ele ficar disponível.
    void this.assinante.subscribe(CANAL);
  }

  async onModuleDestroy() {
    this.mensagens.complete();
    await this.assinante.quit();
  }

  @Post()
  async criar(@Body() body: { item?: unknown; cliente?: unknown }) {
    const texto = (v: unknown, padrao: string) =>
      typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : padrao;

    const pedido = {
      id: await this.redis.incr('pedido:proximo-id'), // INCR é atômico: ids nunca repetem
      item: texto(body?.item, 'Coxinha'),
      cliente: texto(body?.cliente, 'Anônimo'),
      hora: new Date().toLocaleTimeString('pt-BR'),
    };
    // PUBLISH devolve quantas conexões Redis assinam o canal (aqui, o servidor);
    // abasAbertas diz para quantos navegadores o servidor vai repassar.
    const assinantesRedis = await this.redis.publish(CANAL, JSON.stringify(pedido));
    return { pedido, assinantesRedis, abasAbertas: this.abasAbertas };
  }

  private abasAbertas = 0;

  @Sse('stream')
  stream(): Observable<MessageEvent> {
    return new Observable<MessageEvent>((sub) => {
      this.abasAbertas++;
      const s = this.mensagens.pipe(map((msg) => ({ data: JSON.parse(msg) }))).subscribe(sub);
      return () => {
        this.abasAbertas--;
        s.unsubscribe();
      };
    });
  }
}
