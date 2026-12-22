import { randomUUID } from 'node:crypto';
import { API_ENDPOINTS, endpointPath } from '@magenis/api-contract';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import type { Database } from '../../../../infrastructure/database/client.js';
import { BusinessError } from '../../../shared/business-error.js';
import type { ProductImages } from '../../application/ports/product-images.js';

export class MinioImages implements ProductImages {
  constructor(private readonly db: Database) {}
  private storage() {
    const {
      MINIO_ENDPOINT: endpoint,
      MINIO_BUCKET: bucket,
      MINIO_ACCESS_KEY: accessKeyId,
      MINIO_SECRET_KEY: secretAccessKey,
    } = process.env;
    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey)
      throw new BusinessError('STORAGE_UNAVAILABLE', 503);
    return new Bun.S3Client({
      endpoint,
      region: process.env.MINIO_REGION ?? 'us-east-1',
      bucket,
      accessKeyId,
      secretAccessKey,
    });
  }
  async upload(bytes: Buffer) {
    const type = await fileTypeFromBuffer(bytes);
    if (!type || !['image/jpeg', 'image/webp', 'image/png'].includes(type.mime))
      throw new BusinessError('INVALID_IMAGE', 400);
    try {
      await sharp(bytes, { limitInputPixels: 40000000, failOn: 'warning' }).resize(1, 1).toBuffer();
    } catch {
      throw new BusinessError('INVALID_IMAGE', 400);
    }
    const key = randomUUID() + '.' + type.ext;
    const client = this.storage();
    await client.write(key, bytes, { type: type.mime });
    try {
      await this.db.uploadedImage.create({ data: { key, contentType: type.mime } });
    } catch (error) {
      await client.delete(key);
      throw error;
    }
    return { image: endpointPath(API_ENDPOINTS.catalog.media.image, { key }) };
  }
  async read(key: string) {
    return this.readStored(key, true);
  }

  async preview(key: string, thumbnail: boolean) {
    const image = await this.readStored(key, false);
    return sharp(image.bytes)
      .rotate()
      .resize({
        width: thumbnail ? 72 : 720,
        height: thumbnail ? 90 : 900,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp()
      .toBuffer();
  }

  private async readStored(key: string, publishedOnly: boolean) {
    const image = await this.db.uploadedImage.findUnique({ where: { key } });
    const path = endpointPath(API_ENDPOINTS.catalog.media.image, { key });
    if (
      !image ||
      !(await this.db.product.findFirst({
        where: {
          ...(publishedOnly && { active: true }),
          OR: [{ image: path }, { additionalImages: { has: path } }],
        },
        select: { id: true },
      }))
    )
      throw new BusinessError('NOT_FOUND', 404);
    const file = this.storage().file(key);
    try {
      return { bytes: Buffer.from(await file.arrayBuffer()), type: image.contentType };
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'NoSuchKey')
        throw new BusinessError('NOT_FOUND', 404);
      throw error;
    }
  }
}
