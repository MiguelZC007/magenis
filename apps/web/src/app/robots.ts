import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  const paths = ['/admin', '/cart', '/sign-in', '/sign-up', '/my-orders'];
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', ...paths, ...paths.map((path) => '/en' + path)],
    },
    sitemap: (process.env.SITE_ORIGIN ?? 'http://localhost:3000') + '/sitemap.xml',
  };
}
