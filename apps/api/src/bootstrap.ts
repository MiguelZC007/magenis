import multipart from '@fastify/multipart';
import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { API_PREFIX } from '@magenis/api-contract';
import { AppModule, DATABASE } from './app.module.js';
import { ApiErrors } from './infrastructure/http/errors.js';
import type { Database } from './infrastructure/database/client.js';

export async function createApp() {
  const adapter = new FastifyAdapter();
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    logger: ['error', 'warn'],
  });
  await app.register(cookie);
  await app.register(multipart);
  app.setGlobalPrefix(API_PREFIX.slice(1));
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalFilters(new ApiErrors());
  adapter.getInstance().addHook('onClose', async () => app.get<Database>(DATABASE).$disconnect());
  return app;
}
