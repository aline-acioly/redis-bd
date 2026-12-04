import { Module } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { RedisModule } from './redis/redis.module';
import { ProdutosController } from './cache/produtos.controller';
import { CupomController } from './rate-limit/cupom.controller';
import { RankingController } from './ranking/ranking.controller';
import { PedidosController } from './pedidos/pedidos.controller';
import { StatusController } from './status/status.controller';

@Module({
  imports: [
    RedisModule,
    ServeStaticModule.forRoot({ rootPath: join(__dirname, '..', 'public') }),
  ],
  controllers: [ProdutosController, CupomController, RankingController, PedidosController, StatusController],
})
export class AppModule {}
