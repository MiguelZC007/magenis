import { ProductEditor } from '@/features/admin/product-editor';
import '../../product-editor.css';

export default async function EditProductPage({
  params,
}: Readonly<{ params: Promise<{ productId: string }> }>) {
  const { productId } = await params;
  return <ProductEditor key={productId} productId={productId} />;
}
