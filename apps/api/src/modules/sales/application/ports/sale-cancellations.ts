export abstract class SaleCancellations {
  abstract cancel(id: string): Promise<void>;
}
