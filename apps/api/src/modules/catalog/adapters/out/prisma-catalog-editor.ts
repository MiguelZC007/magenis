import { randomUUID } from 'node:crypto';
import { API_ENDPOINTS, endpointPath } from '@magenis/api-contract';
import type { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { BusinessError } from '../../../shared/business-error.js';
import type {
  CatalogEditor,
  CategoryCommand,
  ProductCommand,
  SubcategoryCommand,
} from '../../application/ports/catalog-editor.js';
import { validOffer } from '../../domain/pricing.js';

const slug = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'item';
function nameOf(name: string) {
  if (!name.trim()) throw new BusinessError('INVALID_INPUT', 400);
  return name.trim();
}
async function validateClassification(
  tx: Prisma.TransactionClient,
  categoryId: string,
  subcategoryIds: string[],
) {
  const category = await tx.category.findFirst({
    where: { id: categoryId, active: true },
  });
  const applicable = await tx.subcategory.count({
    where: {
      id: { in: subcategoryIds },
      active: true,
      OR: [{ categories: { none: {} } }, { categories: { some: { id: categoryId } } }],
    },
  });
  if (!category || applicable !== subcategoryIds.length)
    throw new BusinessError('INVALID_CLASSIFICATION');
}

async function changeDiscount(
  tx: Prisma.TransactionClient,
  input: ProductCommand,
  current: string | null,
) {
  const { id, revision, assign } = input.discountChange!;
  if (!input.id) throw new BusinessError('INVALID_INPUT', 400);
  if (assign && current) throw new BusinessError('DISCOUNT_OCCUPIED');
  if (!assign && current !== id) throw new BusinessError('DISCOUNT_CHANGED');
  // Invalidate stale bulk selections when the product editor changes membership.
  const updated = await tx.discount.updateMany({
    where: { id, revision },
    data: { revision: { increment: 1 } },
  });
  if (!updated.count) throw new BusinessError('DISCOUNT_CHANGED');
  if (!assign) return null;
  const discount = await tx.discount.findUniqueOrThrow({ where: { id } });
  validOffer(input.price, discount);
  return id;
}

export class PrismaCatalogEditor implements CatalogEditor {
  constructor(private readonly db: Database) {}
  category(input: CategoryCommand) {
    return serialTransaction(this.db, async (tx) => {
      const name = nameOf(input.name);
      if (
        input.id &&
        !input.active &&
        (await tx.product.count({
          where: { categoryId: input.id, active: true, stock: { gt: 0 } },
        }))
      )
        throw new BusinessError('CLASSIFICATION_IN_USE');
      const data = { name, active: input.active };
      return input.id
        ? tx.category.update({ where: { id: input.id }, data })
        : tx.category.create({
            data: { ...data, slug: slug(name) + '-' + randomUUID().slice(0, 8) },
          });
    });
  }
  subcategory(input: SubcategoryCommand) {
    return serialTransaction(this.db, async (tx) => {
      if (
        (await tx.category.count({ where: { id: { in: input.categoryIds }, active: true } })) !==
        input.categoryIds.length
      )
        throw new BusinessError('INVALID_CLASSIFICATION');
      if (input.id) {
        const affected = await tx.product.findMany({
          where: { active: true, stock: { gt: 0 }, subcategories: { some: { id: input.id } } },
          select: { categoryId: true },
        });
        if (
          affected.some(
            (p) =>
              !input.active ||
              (input.categoryIds.length > 0 && !input.categoryIds.includes(p.categoryId)),
          )
        )
          throw new BusinessError('CLASSIFICATION_IN_USE');
      }
      const data = { name: nameOf(input.name), active: input.active },
        links = input.categoryIds.map((id) => ({ id }));
      return input.id
        ? tx.subcategory.update({
            where: { id: input.id },
            data: { ...data, categories: { set: links } },
          })
        : tx.subcategory.create({ data: { ...data, categories: { connect: links } } });
    });
  }
  publication(productId: string, active: boolean) {
    return serialTransaction(this.db, async (tx) => {
      const where = { id: productId };
      const current = await tx.product.findUniqueOrThrow({
        where,
        select: {
          id: true,
          active: true,
          categoryId: true,
          subcategories: { select: { id: true } },
        },
      });
      if (current.active === active) return { id: current.id, active };
      if (active)
        await validateClassification(
          tx,
          current.categoryId,
          current.subcategories.map(({ id }) => id),
        );
      return tx.product.update({ where, data: { active }, select: { id: true, active: true } });
    });
  }
  product(input: ProductCommand) {
    return serialTransaction(this.db, async (tx) => {
      const previous = input.id
        ? await tx.product.findUniqueOrThrow({
            where: { id: input.id },
            include: { discount: true },
          })
        : null;
      const discountId = input.discountChange
        ? await changeDiscount(tx, input, previous?.discountId ?? null)
        : undefined;
      if (discountId === undefined && previous?.discount)
        validOffer(input.price, previous.discount);
      const stock = previous?.stock ?? input.initialStock ?? 1;
      if (input.active && (!previous || stock > 0 || !previous.active)) {
        await validateClassification(tx, input.categoryId, input.subcategoryIds);
      }
      const additionalImages = input.additionalImages ?? previous?.additionalImages ?? [];
      const paths = [input.image, ...additionalImages];
      if (new Set(paths).size !== paths.length) throw new BusinessError('INVALID_IMAGE', 400);
      const known = new Set(previous ? [previous.image, ...previous.additionalImages] : []);
      const keys = paths
        .filter((path) => !known.has(path))
        .map((path) => {
          const key = path.split('/').at(-1) ?? '';
          if (!key || path !== endpointPath(API_ENDPOINTS.catalog.media.image, { key }))
            throw new BusinessError('INVALID_IMAGE', 400);
          return key;
        });
      if (
        keys.length &&
        (await tx.uploadedImage.count({ where: { key: { in: keys } } })) !== keys.length
      )
        throw new BusinessError('INVALID_IMAGE', 400);
      const data = {
        name: nameOf(input.name),
        description: input.description,
        categoryId: input.categoryId,
        active: input.active,
        price: input.price,
        cost: input.cost,
        image: input.image,
        additionalImages,
        inQuotation: stock > 0 && input.inQuotation,
      };
      const links = input.subcategoryIds.map((id) => ({ id }));
      return previous
        ? tx.product.update({
            where: { id: previous.id },
            data: {
              ...data,
              ...(discountId !== undefined && { discountId }),
              subcategories: { set: links },
            },
          })
        : tx.product.create({
            data: {
              ...data,
              slug: slug(data.name) + '-' + randomUUID().slice(0, 8),
              stock,
              subcategories: { connect: links },
            },
          });
    });
  }
}
