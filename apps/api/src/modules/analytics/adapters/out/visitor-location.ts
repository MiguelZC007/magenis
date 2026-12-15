import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { Logger } from '@nestjs/common';
import { type CityResponse, Reader } from 'mmdb-lib';
import type { VisitorLocation } from '../../application/ports/analytics-store.js';

// Keep one local database in memory, not a cache of addresses or individual lookups.
let database: Promise<Reader<CityResponse> | undefined> | undefined;

async function loadDatabase() {
  try {
    const path = new URL(import.meta.resolve('dbip-city-lite/dbip-city-lite.mmdb.gz'));
    const data = await promisify(gunzip)(await readFile(path));
    return new Reader<CityResponse>(data);
  } catch {
    Logger.warn('Geolocation database unavailable; recording visits without location', 'Analytics');
    return undefined;
  }
}

export async function visitorLocation(ip: string): Promise<VisitorLocation | undefined> {
  const address = ip.replace(/^::ffff:/i, '');
  if (!isIP(ip) || ip === '::1' || address === '127.0.0.1') return;
  database ??= loadDatabase();
  try {
    const record = (await database)?.get(ip);
    const country = record?.country?.iso_code;
    if (!country || !/^[A-Z]{2}$/.test(country) || country === 'ZZ') return;
    return {
      country,
      region: record.subdivisions?.[0]?.names.en ?? null,
      city: record.city?.names.en ?? null,
    };
  } catch {
    // Malformed or unavailable records must not prevent the visit from being counted.
    return undefined;
  }
}
