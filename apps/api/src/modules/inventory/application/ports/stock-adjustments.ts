export abstract class StockAdjustments {
  abstract adjust(
    productId: string,
    input: { requestId: string; quantity: number; reason: string },
  ): Promise<void>;
}
