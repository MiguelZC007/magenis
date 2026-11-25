import { Catch, HttpException, type ExceptionFilter, type ArgumentsHost } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { FastifyReply } from 'fastify';
import { BusinessError } from '../../modules/shared/business-error.js';

@Catch()
export class ApiErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    let status = 500;
    let code = 'INTERNAL_ERROR';
    if (error instanceof BusinessError) {
      status = error.status;
      code = error.code;
    } else if (error instanceof HttpException) {
      status = error.getStatus();
      code =
        (
          {
            400: 'INVALID_INPUT',
            401: 'UNAUTHORIZED',
            403: 'FORBIDDEN',
            404: 'NOT_FOUND',
          } as Record<number, string>
        )[status] ?? code;
    } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      status = 409;
      code = 'ALREADY_EXISTS';
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      status = 404;
      code = 'NOT_FOUND';
    }
    if (error instanceof Error && 'code' in error && error.code === 'FST_REQ_FILE_TOO_LARGE') {
      status = 413;
      code = 'INVALID_IMAGE';
    }
    if (status === 500)
      console.error(error instanceof Error ? error.name : 'Unexpected server error');
    void host.switchToHttp().getResponse<FastifyReply>().status(status).send({ code });
  }
}
