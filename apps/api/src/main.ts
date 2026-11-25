import { createApp } from './bootstrap.js';
const app = await createApp();
app.enableShutdownHooks();
await app.listen(Number(process.env.API_PORT ?? 4310), '0.0.0.0');
