import { passwords } from './modules/auth/adapters/out/passwords.js';
import { connectDatabase } from './infrastructure/database/client.js';

const db = connectDatabase();
try {
  const samples = [
    {
      slug: 'pantalon-de-pinzas',
      name: 'Pantalón de pinzas',
      description: 'Pantalón de corte recto y cintura alta.',
      category: 'Ropa',
      image: '/samples/trousers.jpg',
      price: 18000,
      cost: 9000,
    },
    {
      slug: 'labial-rosa',
      name: 'Labial rosa',
      description: 'Color rosa para el maquillaje de todos los días.',
      category: 'Maquillaje',
      image: '/samples/lipstick.jpg',
      price: 6500,
      cost: 3000,
    },
    {
      slug: 'abrigo-clasico',
      name: 'Abrigo clásico',
      description: 'Abrigo de corte largo con solapas.',
      category: 'Ropa',
      image: '/samples/coat.jpg',
      price: 32000,
      cost: 16000,
    },
  ];
  const categoryNames = [...new Set(samples.map((sample) => sample.category))];
  const categories = await Promise.all(
    categoryNames.map((name) =>
      db.category.upsert({
        where: { name },
        create: { name, slug: name.toLowerCase() },
        update: {},
      }),
    ),
  );
  await Promise.all(
    samples.map(({ category, ...sample }) =>
      db.product.upsert({
        where: { slug: sample.slug },
        create: {
          ...sample,
          categoryId: categories.find((group) => group.name === category)!.id,
          stock: 5,
        },
        update: {},
      }),
    ),
  );
  if (process.env.SEED_ADMIN_EMAIL && process.env.SEED_ADMIN_PASSWORD) {
    const email = process.env.SEED_ADMIN_EMAIL.trim().toLowerCase();
    const passwordHash = await passwords.hash(process.env.SEED_ADMIN_PASSWORD);
    await db.account.upsert({
      where: { email },
      create: { name: 'Magenis', role: 'ADMIN', email, passwordHash },
      update: {},
    });
  }
} finally {
  await db.$disconnect();
}
