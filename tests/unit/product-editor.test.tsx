// @vitest-environment jsdom
import './web-setup';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Panel } from '../../apps/web/src/features/admin/panel';
import { ProductEditor, ProductForm } from '../../apps/web/src/features/admin/product-editor';
import { ProductPhotos } from '../../apps/web/src/features/admin/product-list';
import { ApiError } from '../../apps/web/src/lib/api/request';
import { API_ENDPOINTS as api } from '../../packages/api-contract/src';
import { routing } from './web-setup';

const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/session', () => ({ authenticated: request }));
const options = {
  categories: [
    { id: 'c', name: 'Ropa', active: true },
    { id: 'd', name: 'Calzado', active: true },
  ],
  subcategories: [
    { id: 's', name: 'Blusas', active: true, categoryIds: ['c'] },
    { id: 'g', name: 'Verano', active: true, categoryIds: [] },
    { id: 'x', name: 'Antigua', active: false, categoryIds: [] },
  ],
};
const promotion = {
  id: 'sale',
  revision: 3,
  name: 'Temporada',
  kind: 'FIXED' as const,
  value: 500,
  active: true,
  startsAt: null,
  endsAt: null,
};
const row = {
  discountId: null,
  discounts: [promotion],
  id: 'p',
  name: 'Blusa',
  amount: 12000,
  cost: 4500,
  stock: 2,
  categoryId: 'c',
  active: true,
  image: '/a.jpg',
};
const button = (name: string) => screen.getByRole('button', { name });
const change = (name: string, value: string) =>
  fireEvent.change(document.querySelector('[name="' + name + '"]')!, { target: { value } });
const selectFiles = (label: string, ...files: File[]) =>
  fireEvent.change(screen.getByLabelText(label, { selector: 'input' }), { target: { files } });
const photo = (name: string) => new File(['img'], name, { type: 'image/jpeg' });
const save = () => fireEvent.click(button('Guardar producto'));
const revoke = vi.fn();
beforeEach(() => {
  request.mockReset();
  revoke.mockReset();
  class BrowserURL extends URL {
    static createObjectURL(file: Blob) {
      return 'blob:' + ((file as File).name || 'preview');
    }
    static revokeObjectURL = revoke;
  }
  vi.stubGlobal('URL', BrowserURL);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([1, 2, 3, 4, 5])(
  'muestra como máximo tres miniaturas de %i fotos y abre el detalle',
  (count) => {
    const open = vi.fn();
    const additionalImages = Array.from({ length: count - 1 }, (_, n) => '/' + n + '.jpg');
    const { container } = render(<ProductPhotos row={{ ...row, additionalImages }} open={open} />);
    expect([...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(
      [row.image, ...additionalImages].slice(0, 3),
    );
    expect(Boolean(screen.queryByText('+'))).toBe(count > 3);
    fireEvent.click(button('Ver fotos de Blusa (' + count + ')'));
    expect(open).toHaveBeenCalledOnce();
  },
);

it('recupera la ficha, recalcula la oferta y vuelve a la página filtrada sin reenviar existencias', async () => {
  routing.params = new URLSearchParams('q=blusa&page=2&pageSize=25');
  request
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(row)
    .mockResolvedValueOnce(options)
    .mockResolvedValueOnce({ ...row, discountId: promotion.id });
  render(<ProductEditor productId="p" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Volver a intentar' }));
  await screen.findByDisplayValue('Blusa');
  expect(screen.getByText('Bs 115,00', { selector: '.money' })).toBeTruthy();
  change('price', '4');
  save();
  expect(screen.getByText(/Revisa el descuento/)).toBeTruthy();
  change('price', '52,99');
  change('description', '  Manga corta  ');
  expect(screen.getByText('Bs 47,99', { selector: '.money' })).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox'));
  save();
  await waitFor(() =>
    expect(routing.replace).toHaveBeenCalledWith('/admin/products?q=blusa&page=2&pageSize=25'),
  );
  expect(request).toHaveBeenLastCalledWith(api.catalog.products.save, {
    body: {
      id: 'p',
      name: 'Blusa',
      description: 'Manga corta',
      price: 5299,
      cost: 4500,
      categoryId: 'c',
      subcategoryIds: [],
      active: true,
      image: '/a.jpg',
      additionalImages: [],
      inQuotation: true,
    },
  });
});

it('pide confirmación antes de perder los cambios y conserva las subcategorías aplicables', async () => {
  request.mockResolvedValue(options);
  const historyNavigation = new EventTarget();
  vi.stubGlobal('navigation', historyNavigation);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(
    <>
      <a href="#otro">Otro</a>
      <ProductEditor />
    </>,
  );
  await screen.findByText('Información general');
  change('category', 'c');
  const tags = screen.getByRole('combobox', { name: 'Subcategorías' });
  fireEvent.mouseDown(tags);
  expect(screen.queryByRole('option', { name: 'Antigua' })).toBeNull();
  fireEvent.click(await screen.findByRole('option', { name: 'Blusas' }));
  fireEvent.click(screen.getByRole('option', { name: 'Verano' }));
  fireEvent.keyDown(tags, { key: 'Escape' });
  change('category', 'd');
  expect(screen.queryByText('Blusas')).toBeNull();
  expect(screen.getByText('Verano')).toBeTruthy();
  const traversal = Object.assign(new Event('navigate', { cancelable: true }), {
    navigationType: 'traverse',
    destination: { sameDocument: true },
  });
  expect(historyNavigation.dispatchEvent(traversal)).toBe(false);
  expect(fireEvent.click(screen.getByText('Otro'))).toBe(false);
  expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(false);
  fireEvent.click(button('Cancelar'));
  expect(routing.replace).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(button('Cancelar'));
  expect(routing.replace).toHaveBeenCalledWith('/admin/products');
});

it('valida el stock y los importes, ordena y reemplaza fotos, y reintenta solo la carga fallida', async () => {
  const back = vi.fn();
  render(<ProductForm options={options} back={back} />);
  change('stock', '-1');
  change('price', '1.235');
  change('cost', '999999999');
  save();
  expect(screen.getByText(/número entero/)).toBeTruthy();
  expect(screen.getAllByText(/Ingresa un importe/)).toHaveLength(2);
  expect(screen.getByText('Agrega al menos una foto.')).toBeTruthy();
  change('name', ' Labial ');
  change('category', 'c');
  change('cost', '0');
  change('price', '45.10');
  change('stock', '0');
  expect((screen.getByRole('checkbox') as HTMLInputElement).disabled).toBe(true);
  fireEvent.click(screen.getByLabelText('Oculto'));
  selectFiles('Agregar fotos', new File(['text'], 'bad.txt'));
  expect(screen.getByText(/bad.txt/).textContent).toContain('bad.txt');
  selectFiles('Agregar fotos', photo('a'), photo('b'), photo('c'));
  fireEvent.click(button('Mover foto 1 hacia adelante'));
  fireEvent.click(button('Mover foto 3 hacia atrás'));
  expect(screen.getByAltText('Portada').getAttribute('src')).toBe('blob:b');
  fireEvent.click(button('Quitar foto 3'));
  selectFiles('Reemplazar foto 2', photo('d'));
  fireEvent.click(button('Usar foto 2 como portada'));
  expect(screen.getByAltText('Portada').getAttribute('src')).toBe('blob:d');
  expect(revoke).toHaveBeenCalledWith('blob:c');
  const [first, second] = screen.getAllByRole('listitem');
  fireEvent.dragStart(first!, { dataTransfer: { setData: vi.fn() } });
  fireEvent.dragOver(second!);
  fireEvent.drop(second!);
  fireEvent.dragEnd(first!);
  expect(screen.getByAltText('Portada').getAttribute('src')).toBe('blob:b');
  request
    .mockResolvedValueOnce({ image: '/b' })
    .mockRejectedValueOnce(new ApiError('INVALID_IMAGE', 400))
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce({ image: '/d' });
  save();
  await screen.findByText('Imagen no válida. Usa JPEG, PNG o WebP.');
  save();
  await screen.findByText(/No se pudo subir/);
  save();
  await waitFor(() => expect(back).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledTimes(5);
  expect(request).toHaveBeenLastCalledWith(api.catalog.products.save, {
    body: expect.objectContaining({
      name: 'Labial',
      price: 4510,
      initialStock: 0,
      inQuotation: false,
      active: false,
      image: '/b',
      additionalImages: ['/d'],
    }),
  });
});

it('carga vistas privadas bajo demanda y libera la URL al salir', async () => {
  const observers: Array<(entries: { isIntersecting: boolean }[]) => void> = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (typeof observers)[number]) {
        observers.push(callback);
      }
      observe() {}
      disconnect() {}
    },
  );
  request.mockResolvedValueOnce(new Blob(['img'])).mockRejectedValueOnce(new Error());
  const { container, unmount } = render(
    <ProductPhotos
      row={{ ...row, image: '/api/media/cover', additionalImages: ['/api/media/second'] }}
      open={vi.fn()}
    />,
  );
  observers[0]!([{ isIntersecting: false }]);
  expect(request).not.toHaveBeenCalled();
  for (const observe of observers) observe([{ isIntersecting: true }]);
  await screen.findByText('—');
  expect(container.querySelector('img')?.src).toBe('blob:preview');
  expect(request).toHaveBeenCalledWith(
    api.catalog.media.preview,
    expect.objectContaining({
      params: { key: 'cover' },
      query: { size: 'thumb' },
      responseType: 'blob',
    }),
  );
  unmount();
  expect(revoke).toHaveBeenCalledWith('blob:preview');
});

it('mantiene la página al ocultar y deshacer y muestra errores al publicar', async () => {
  window.history.replaceState(null, '', '/admin/products?page=2&pageSize=25');
  let active = true;
  let blocked = false;
  request.mockImplementation(async (endpoint, params) => {
    if (endpoint === api.catalog.options) return options;
    if (endpoint === api.catalog.products.publication) {
      if (blocked) throw new ApiError('INVALID_CLASSIFICATION', 409);
      active = params.body.active;
      return { id: row.id, active };
    }
    return { items: [{ ...row, active }], page: 2, total: 26, pageSize: 25, hasMore: false };
  });
  render(<Panel section="products" />);
  const hide = async () =>
    fireEvent.click(await screen.findByRole('button', { name: 'Ocultar Blusa' }));
  await hide();
  expect(request).toHaveBeenCalledWith(api.catalog.products.publication, {
    params: { productId: 'p' },
    body: { active: false },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Deshacer' }));
  await hide();
  const publish = await screen.findByRole('button', { name: 'Publicar Blusa' });
  blocked = true;
  fireEvent.click(publish);
  await screen.findByText('Revisa las categorías y subcategorías seleccionadas.');
  blocked = false;
  fireEvent.click(button('Publicar Blusa'));
  await screen.findByText('Blusa se publicó en la tienda');
  expect(window.location.search).toBe('?page=2&pageSize=25');
});

it('exige reclasificar antes de publicar un producto con subcategoría deshabilitada', async () => {
  const back = vi.fn();
  render(
    <ProductForm options={options} row={{ ...row, active: false, linkedIds: ['x'] }} back={back} />,
  );
  fireEvent.click(screen.getByLabelText('Publicado'));
  save();
  expect(screen.getByText('Revisa las categorías y subcategorías seleccionadas.')).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  change('category', 'd');
  save();
  await waitFor(() => expect(back).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledWith(api.catalog.products.save, {
    body: expect.objectContaining({ active: true, categoryId: 'd', subcategoryIds: [] }),
  });
});

it('asigna la promoción elegida junto con el precio y advierte cuando queda por debajo del costo', async () => {
  const back = vi.fn();
  render(<ProductForm row={row} options={options} back={back} />);
  change('price', '46');
  change('discount', promotion.id);
  expect(screen.getByText('Precio inferior al costo')).toBeTruthy();
  expect(screen.getByText('Bs 46,00').tagName).toBe('DEL');
  save();
  await waitFor(() => expect(back).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledWith(api.catalog.products.save, {
    body: expect.objectContaining({
      price: 4600,
      discountChange: { id: promotion.id, revision: 3, assign: true },
    }),
  });
});

it('muestra una promoción inactiva sin rebajar el precio público y permite quitarla', async () => {
  const back = vi.fn();
  render(
    <ProductForm
      row={{ ...row, discountId: promotion.id, discounts: [{ ...promotion, active: false }] }}
      options={options}
      back={back}
    />,
  );
  expect(screen.getByRole('option', { name: /Temporada.*Inactivo/ })).toBeTruthy();
  expect(screen.getByText('Bs 120,00').tagName).not.toBe('DEL');
  change('discount', '');
  save();
  await waitFor(() => expect(back).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledWith(api.catalog.products.save, {
    body: expect.objectContaining({
      discountChange: { id: promotion.id, revision: 3, assign: false },
    }),
  });
});
