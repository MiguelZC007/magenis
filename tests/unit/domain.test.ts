import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../apps/api/src/generated/prisma/client';
import { serialTransaction } from '../../apps/api/src/infrastructure/database/transaction';
import { AuthService } from '../../apps/api/src/modules/auth/application/auth-service';
import { reviewCart } from '../../apps/api/src/modules/cart/domain/review-cart';
import { publicProduct } from '../../apps/api/src/modules/catalog/domain/product';
import { ApproveQuotation } from '../../apps/api/src/modules/quotations/application/use-cases/approve-quotation';
import { API_ENDPOINTS, endpointPath, parseCatalogSort } from '../../packages/api-contract/src';

const product = {
  id: 'p',
  name: 'Product',
  price: 100,
  stock: 2,
  active: true,
  image: '/cover.jpg',
  slug: 'product',
};
const selection = { productId: 'p', quantity: 1, expectedPrice: 100 };
describe('cart review', () => {
  it('prices valid lines and never exposes purchase costs', () => {
    expect(reviewCart([selection], [product])).toEqual({
      lines: [
        {
          ...selection,
          price: 100,
          availableStock: 2,
          name: 'Product',
          image: '/cover.jpg',
          slug: 'product',
          subtotal: 100,
          issue: null,
        },
      ],
      total: 100,
      canSubmit: true,
    });
  });
  it.each([
    [[], 'UNAVAILABLE', 0],
    [[{ ...product, active: false }], 'UNAVAILABLE', 0],
    [[{ ...product, stock: 0, active: false }], 'UNAVAILABLE', 0],
    [[{ ...product, stock: 0 }], 'UNAVAILABLE', 0],
    [[{ ...product, price: 125 }], 'PRICE_CHANGED', 125],
  ])('reports availability or a price change', (products, issue, total) => {
    const review = reviewCart([selection], products);
    expect(review.lines[0]?.issue).toBe(issue);
    expect(review.total).toBe(total);
    expect(review.canSubmit).toBe(false);
    if (!products[0]?.active) {
      expect(review.lines[0]).not.toHaveProperty('image');
      expect(review.lines[0]).not.toHaveProperty('slug');
    }
  });
  it('rejects excessive quantities, duplicate products and empty carts', () => {
    expect(reviewCart([{ ...selection, quantity: 3 }], [product]).lines[0]?.issue).toBe(
      'INSUFFICIENT_STOCK',
    );
    expect(() => reviewCart([selection, selection], [product])).toThrow('INVALID_INPUT');
    expect(reviewCart([], []).canSubmit).toBe(false);
  });
});
describe('authentication', () => {
  const identity = {
    id: 'customer',
    name: 'Ana',
    role: 'CUSTOMER' as const,
    passwordHash: 'hash',
    enabled: true,
  };
  function service() {
    const store = {
      find: vi.fn().mockResolvedValue(identity),
      create: vi.fn().mockResolvedValue(identity),
    };
    const passwords = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    };
    return { store, passwords, auth: new AuthService(store, passwords) };
  }
  it('normalizes equivalent Bolivian phones and trims the name', async () => {
    const { auth, store } = service();
    await auth.register(' Ana ', '69680252', 'password');
    expect(store.create).toHaveBeenCalledWith('Ana', '+59169680252', 'hashed');
    await auth.signIn('+591 69680252', 'password', 'CUSTOMER');
    expect(store.find).toHaveBeenCalledWith('+59169680252', 'CUSTOMER');
  });
  it('returns only the public identity and normalizes admin email', async () => {
    const { auth, store } = service();
    expect(await auth.signIn(' Admin@Example.com ', 'password', 'ADMIN')).toEqual({
      id: 'customer',
      name: 'Ana',
      role: 'CUSTOMER',
    });
    expect(store.find).toHaveBeenCalledWith('admin@example.com', 'ADMIN');
  });
  it('rejects invalid registration fields and phones', async () => {
    const { auth } = service();
    await expect(auth.register('', '69680252', 'password')).rejects.toThrow('INVALID_INPUT');
    await expect(auth.register('Ana', 'invalid', 'password')).rejects.toThrow('INVALID_PHONE');
    await expect(auth.signIn('1', 'password', 'CUSTOMER')).rejects.toThrow('INVALID_PHONE');
  });
  it.each([null, { ...identity, enabled: false }, identity])(
    'rejects missing, disabled or bad-password identities',
    async (account) => {
      const { auth, store, passwords } = service();
      store.find.mockResolvedValue(account);
      passwords.verify.mockResolvedValue(false);
      await expect(auth.signIn('69680252', 'bad', 'CUSTOMER')).rejects.toThrow('UNAUTHORIZED');
    },
  );
});
describe('quotation approval', () => {
  function fixture() {
    const tx = {
      claimPending: vi.fn().mockResolvedValue(true),
      previouslyApproved: vi.fn().mockResolvedValue(false),
      lines: vi.fn().mockResolvedValue([{ productId: 'p', quantity: 1 }]),
      takeAvailableUnits: vi.fn().mockResolvedValue(true),
      createSale: vi.fn(),
    };
    return { tx, service: new ApproveQuotation({ transaction: (work) => work(tx) }) };
  }
  it('takes exactly the agreed units and creates one sale', async () => {
    const { tx, service } = fixture();
    await service.execute('quote');
    expect(tx.takeAvailableUnits).toHaveBeenCalledWith('p', 1, undefined);
    expect(tx.createSale).toHaveBeenCalledWith('quote');
  });
  it('handles repeated approvals without creating another sale', async () => {
    const { tx, service } = fixture();
    tx.claimPending.mockResolvedValue(false);
    tx.previouslyApproved.mockResolvedValue(true);
    await service.execute('quote');
    expect(tx.createSale).not.toHaveBeenCalled();
  });
  it('rejects closed quotations and insufficient stock', async () => {
    const { tx, service } = fixture();
    tx.claimPending.mockResolvedValue(false);
    await expect(service.execute('quote')).rejects.toThrow('QUOTATION_CLOSED');
    tx.claimPending.mockResolvedValue(true);
    tx.takeAvailableUnits.mockResolvedValue(false);
    await expect(service.execute('quote')).rejects.toThrow('INSUFFICIENT_STOCK');
    expect(tx.createSale).not.toHaveBeenCalled();
  });
});
describe('public product and contract', () => {
  it.each([
    [0, false, 'SOLD'],
    [2, true, 'IN_QUOTATION'],
    [2, false, 'AVAILABLE'],
  ] as const)('uses stock and quotation state', (stock, inQuotation, state) => {
    const record = {
      ...product,
      slug: 'product',
      description: '',
      image: 'cover',
      additionalImages: ['photo'],
      category: { id: 'c', name: 'C', slug: 'c' },
      stock,
      inQuotation,
      cost: 20,
    };
    const view = publicProduct(record);
    expect(view.state).toBe(state);
    expect(view.canAdd).toBe(stock > 0);
    expect(view.images).toEqual(['cover', 'photo']);
    expect(view).not.toHaveProperty('cost');
  });
  it('encodes URL parameters and restricts sorting', () => {
    expect(endpointPath(API_ENDPOINTS.catalog.products.bySlug, { slug: 'a/b' })).toBe(
      '/api/products/a%2Fb',
    );
    expect(() => endpointPath(API_ENDPOINTS.catalog.products.bySlug)).toThrow(
      'Missing route parameter',
    );
    for (const value of ['price-asc', 'price-desc', 'name', undefined, 'bad'])
      expect(parseCatalogSort(value)).toBe(
        ['price-asc', 'price-desc'].includes(value!) ? value : 'name',
      );
  });
});
describe('serializable retry', () => {
  it('retries serialization conflicts up to four attempts', async () => {
    const error = new Prisma.PrismaClientKnownRequestError('conflict', {
      code: 'P2034',
      clientVersion: 'test',
    });
    const transaction = vi.fn().mockRejectedValue(error);
    await expect(serialTransaction({ $transaction: transaction } as never, vi.fn())).rejects.toBe(
      error,
    );
    expect(transaction).toHaveBeenCalledTimes(4);
    transaction.mockReset().mockRejectedValueOnce(error).mockResolvedValue('success');
    await expect(serialTransaction({ $transaction: transaction } as never, vi.fn())).resolves.toBe(
      'success',
    );
  });
  it('propagates other errors without retry', async () => {
    const transaction = vi.fn().mockRejectedValue(new Error('connection'));
    await expect(
      serialTransaction({ $transaction: transaction } as never, vi.fn()),
    ).rejects.toThrow('connection');
    expect(transaction).toHaveBeenCalledTimes(1);
    transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('other', { code: 'P2002', clientVersion: 'test' }),
    );
    await expect(
      serialTransaction({ $transaction: transaction } as never, vi.fn()),
    ).rejects.toThrow('other');
  });
});
