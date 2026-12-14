import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MinioImages } from '../../apps/api/src/modules/catalog/adapters/out/minio-images';
import { ApiErrors } from '../../apps/api/src/infrastructure/http/errors';
import { BusinessError } from '../../apps/api/src/modules/shared/business-error';
import { Prisma } from '../../apps/api/src/generated/prisma/client';
const requireApi = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const { HttpException } = requireApi('@nestjs/common');
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function fixture() {
  const db = {
    uploadedImage: {
      create: vi.fn(),
      findUnique: vi.fn().mockResolvedValue({ contentType: 'image/jpeg' }),
    },
    product: { findFirst: vi.fn().mockResolvedValue({ id: 'p' }) },
  };
  return { db, images: new MinioImages(db as never) };
}
describe('validated object storage', () => {
  it('rejects unsupported and damaged files before uploading', async () => {
    const { images } = fixture();
    for (const bytes of [
      Buffer.from('not an image'),
      Buffer.from('%PDF-1.4 test'),
      Buffer.from('89504e470d0a1a0a0000000d4948445200000010000000100806000000', 'hex'),
    ]) {
      await expect(images.upload(bytes)).rejects.toThrow('INVALID_IMAGE');
    }
  });
  it('requires configured storage and retains the original byte sequence', async () => {
    const bytes = await readFile(
      new URL('../../apps/web/public/samples/coat.jpg', import.meta.url),
    );
    const { db, images } = fixture();
    vi.stubEnv('MINIO_ENDPOINT', undefined);
    await expect(images.upload(bytes)).rejects.toThrow('STORAGE_UNAVAILABLE');
    for (const [key, value] of Object.entries({
      MINIO_ENDPOINT: 'http://localhost:9002',
      MINIO_BUCKET: 'fixture',
      MINIO_ACCESS_KEY: 'fixture',
      MINIO_SECRET_KEY: 'fixture',
    }))
      vi.stubEnv(key, value);
    const write = vi.fn();
    const remove = vi.fn();
    const arrayBuffer = vi.fn().mockResolvedValue(bytes);
    vi.stubGlobal('Bun', {
      S3Client: class {
        write = write;
        delete = remove;
        file = () => ({ arrayBuffer });
      },
    });
    const result = await images.upload(bytes);
    expect(result.image).toMatch(/^\/api\/media\/.*\.jpg$/);
    expect(write).toHaveBeenCalledWith(result.image.split('/').pop(), bytes, {
      type: 'image/jpeg',
    });
    expect((await images.read('key')).bytes).toEqual(bytes);
    expect(db.uploadedImage.create).toHaveBeenCalled();
    db.uploadedImage.create.mockRejectedValue(new Error('db-write'));
    await expect(images.upload(bytes)).rejects.toThrow('db-write');
    expect(remove).toHaveBeenCalledWith(write.mock.lastCall?.[0]);
    arrayBuffer.mockRejectedValueOnce(Object.assign(new Error(), { code: 'NoSuchKey' }));
    await expect(images.read('key')).rejects.toThrow('NOT_FOUND');
    arrayBuffer.mockRejectedValueOnce(new Error('offline'));
    await expect(images.read('key')).rejects.toThrow('offline');
    db.product.findFirst.mockResolvedValue(null);
    await expect(images.read('key')).rejects.toThrow('NOT_FOUND');
    db.uploadedImage.findUnique.mockResolvedValue(null);
    await expect(images.read('key')).rejects.toThrow('NOT_FOUND');
  });
});
describe('safe HTTP error responses', () => {
  it.each([
    [new BusinessError('CART_CHANGED'), 409, 'CART_CHANGED'],
    [new HttpException('bad', 400), 400, 'INVALID_INPUT'],
    [new HttpException('bad', 401), 401, 'UNAUTHORIZED'],
    [new HttpException('bad', 403), 403, 'FORBIDDEN'],
    [new HttpException('bad', 404), 404, 'NOT_FOUND'],
    [new HttpException('bad', 429), 429, 'INTERNAL_ERROR'],
    [
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
      409,
      'ALREADY_EXISTS',
    ],
    [
      new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: 'test' }),
      404,
      'NOT_FOUND',
    ],
    [
      Object.assign(new Error('too large'), { code: 'FST_REQ_FILE_TOO_LARGE' }),
      413,
      'INVALID_IMAGE',
    ],
    [new Error('sensitive SQL'), 500, 'INTERNAL_ERROR'],
    ['unexpected', 500, 'INTERNAL_ERROR'],
  ])('sanitizes exceptions', (error, status, code) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reply = { status: vi.fn().mockReturnThis(), send: vi.fn() };
    const host = { switchToHttp: () => ({ getResponse: () => reply }) };
    new ApiErrors().catch(error, host as never);
    expect(reply.status).toHaveBeenCalledWith(status);
    expect(reply.send).toHaveBeenCalledWith({ code });
  });
});
