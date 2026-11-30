function databaseTarget(connectionString: string) {
  const url = new URL(connectionString);
  const loopback = ['localhost', '127.0.0.1', '[::1]'];
  const host = loopback.includes(url.hostname) ? 'loopback' : url.hostname;
  return [host, url.port || '5432', decodeURIComponent(url.pathname)].join(':');
}

export function testDatabaseUrl() {
  const { TEST_DATABASE_URL, DATABASE_URL } = process.env;
  if (
    !TEST_DATABASE_URL ||
    (DATABASE_URL && databaseTarget(TEST_DATABASE_URL) === databaseTarget(DATABASE_URL))
  )
    throw new Error('TEST_DATABASE_URL must identify a separate test database.');

  return TEST_DATABASE_URL;
}
