import { ArgumentsHost, Catch, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

const ERROS_DE_CONEXAO = [
  'MaxRetriesPerRequestError',
  'ECONNREFUSED',
  'Connection is closed',
  "Stream isn't writeable", // enableOfflineQueue: false e sem conexão
];

// Se o Redis cair, responde 503 com uma mensagem clara em vez de um 500 com stack trace.
// Os outros erros seguem o tratamento padrão do Nest.
@Catch()
export class RedisForaFilter extends BaseExceptionFilter {
  private readonly log = new Logger('Redis');
  private ultimoAviso = 0;

  catch(erro: unknown, host: ArgumentsHost) {
    const texto = erro instanceof Error ? `${erro.name} ${erro.message}` : '';
    if (!ERROS_DE_CONEXAO.some((e) => texto.includes(e))) {
      return super.catch(erro, host);
    }
    // O painel consulta a API a cada segundo; avisa no máximo a cada 5s para não poluir o terminal.
    if (Date.now() - this.ultimoAviso > 5000) {
      this.ultimoAviso = Date.now();
      this.log.warn('requisições recusadas com 503: Redis fora do ar');
    }
    host
      .switchToHttp()
      .getResponse()
      .status(HttpStatus.SERVICE_UNAVAILABLE)
      .json({ erro: 'Redis fora do ar. Tente: docker compose up -d' });
  }
}
