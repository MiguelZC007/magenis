export abstract class ProductImages {
  abstract upload(bytes: Buffer): Promise<{ image: string }>;
  abstract read(key: string): Promise<{ bytes: Buffer; type: string }>;
}
