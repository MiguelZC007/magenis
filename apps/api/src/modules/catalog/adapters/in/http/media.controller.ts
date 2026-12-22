import { API_ENDPOINTS } from '@magenis/api-contract';
import { Controller, Inject, Param, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { BusinessError } from '../../../../shared/business-error.js';
import { ProductImages } from '../../../application/ports/product-images.js';
@Controller()
export class MediaController {
  constructor(@Inject(ProductImages) private readonly images: ProductImages) {}
  @HttpEndpoint(API_ENDPOINTS.catalog.media.upload, 'ADMIN')
  async upload(@Req() req: FastifyRequest) {
    const file = await req.file({
      limits: { fileSize: Number(process.env.MAX_IMAGE_BYTES ?? 16777216), files: 1 },
    });
    if (!file) throw new BusinessError('INVALID_IMAGE', 400);
    return this.images.upload(await file.toBuffer());
  }
  @HttpEndpoint(API_ENDPOINTS.catalog.media.preview, 'ADMIN')
  async preview(
    @Param('key') key: string,
    @Query('size') size: string | undefined,
    @Res() reply: FastifyReply,
  ) {
    const bytes = await this.images.preview(key, size === 'thumb');
    return reply.header('Cache-Control', 'private, no-store').type('image/webp').send(bytes);
  }
  @HttpEndpoint(API_ENDPOINTS.catalog.media.image, 'PUBLIC')
  async read(@Param('key') key: string, @Res() reply: FastifyReply) {
    const image = await this.images.read(key);
    return reply.type(image.type).send(image.bytes);
  }
}
