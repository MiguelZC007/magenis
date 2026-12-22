export abstract class ProductImages {
  abstract upload(bytes: Buffer): Promise<{ image: string }>;
  abstract preview(key: string, thumbnail: boolean): Promise<Buffer>;
  abstract read(key: string): Promise<{ bytes: Buffer; type: string }>;
}
