import type { ProductImages } from '../../application/ports/product-images.js';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { API_ENDPOINTS, endpointPath } from '@magenis/api-contract';
import type { Database } from '../../../../infrastructure/database/client.js';
import { BusinessError } from '../../../shared/business-error.js';

export class MinioImages implements ProductImages {
  constructor(private readonly db: Database) {}
  private storage() {
    const {
      MINIO_ENDPOINT: endpoint,
      MINIO_BUCKET: Bucket,
      MINIO_ACCESS_KEY: accessKeyId,
      MINIO_SECRET_KEY: secretAccessKey,
    } = process.env;
    if (!endpoint || !Bucket || !accessKeyId || !secretAccessKey)
      throw new BusinessError('STORAGE_UNAVAILABLE', 503);
    const client = new S3Client({
      endpoint,
      region: process.env.MINIO_REGION ?? 'us-east-1',
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
    return { client, Bucket };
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
    const { client, Bucket } = this.storage();
    try {
      await client.send(
        new PutObjectCommand({ Bucket, Key: key, Body: bytes, ContentType: type.mime }),
      );
      try {
        await this.db.uploadedImage.create({ data: { key, contentType: type.mime } });
      } catch (error) {
        await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
        throw error;
      }
    } finally {
      client.destroy();
    }
    return { image: endpointPath(API_ENDPOINTS.catalog.media.image, { key }) };
  }
  async read(key: string) {
    const image = await this.db.uploadedImage.findUnique({ where: { key } });
    const path = endpointPath(API_ENDPOINTS.catalog.media.image, { key });
    if (
      !image ||
      !(await this.db.product.findFirst({
        where: { active: true, OR: [{ image: path }, { additionalImages: { has: path } }] },
        select: { id: true },
      }))
    )
      throw new BusinessError('NOT_FOUND', 404);
    const { client, Bucket } = this.storage();
    try {
      const result = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      if (!result.Body) throw new BusinessError('NOT_FOUND', 404);
      return {
        bytes: Buffer.from(await result.Body.transformToByteArray()),
        type: image.contentType,
      };
    } finally {
      client.destroy();
    }
  }
}
