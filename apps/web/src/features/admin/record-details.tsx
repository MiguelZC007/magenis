import type { AdminRow, CatalogOption } from '@magenis/api-contract';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { DetailFields } from '@/components/record-dialog';
import { money } from '@/lib/money';
import { AdminLoadError } from './admin-list';
import { useProductOrigins } from './stock-selection';

function InventoryOrigins({ productId }: Readonly<{ productId: string }>) {
  const t = useTranslations();
  const { sources, error, reload } = useProductOrigins(productId);
  if (error) return <AdminLoadError error={error} retry={reload} />;
  if (!sources) return <output>{t('common.loading')}</output>;
  return (
    <DetailFields
      fields={sources
        .filter(({ quantity }) => quantity > 0)
        .map(({ lotNumber, quantity }) => [
          lotNumber === null ? t('lots.unassigned') : t('lots.number', { number: lotNumber }),
          quantity,
        ])}
    />
  );
}

export function ProductDetails({
  row,
  subcategories,
  inventory,
}: Readonly<{
  row: AdminRow;
  subcategories: CatalogOption[];
  inventory: boolean;
}>) {
  const t = useTranslations();
  const locale = useLocale();
  const photos = row.image ? [row.image, ...(row.additionalImages ?? [])] : [];
  const linked = subcategories.filter(({ id }) => row.linkedIds?.includes(id));
  return (
    <>
      <DetailFields
        fields={[
          [t('editor.cost'), row.cost === undefined ? '—' : money(row.cost, locale)],
          [t('panel.subcategories'), linked.map(({ name }) => name).join(', ') || '—'],
          [t('editor.description'), row.description || '—'],
        ]}
      />
      {inventory && (
        <>
          <DetailFields
            fields={[
              [t('editor.price'), row.amount === undefined ? '—' : money(row.amount, locale)],
              [
                t('adminTable.publication'),
                t(row.active ? 'adminUi.published' : 'adminUi.unpublished'),
              ],
            ]}
          />
          <InventoryOrigins productId={row.id} />
        </>
      )}
      {photos.length > 0 && (
        <div className="record-photos">
          {photos.map((src, index) => (
            <Image
              key={src}
              src={src}
              width={360}
              height={450}
              sizes="(max-width: 600px) 42vw, 260px"
              alt={t('catalog.galleryPhoto', {
                name: row.name,
                position: index + 1,
                total: photos.length,
              })}
            />
          ))}
        </div>
      )}
    </>
  );
}
