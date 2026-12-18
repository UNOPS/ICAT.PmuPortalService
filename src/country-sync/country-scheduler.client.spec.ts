import { createServer, IncomingMessage, Server } from 'http';
import { AddressInfo } from 'net';

import { CountrySchedulerClient, CountrySchedulerError } from './country-scheduler.client';

describe('CountrySchedulerClient', () => {
  const env = process.env;
  let server: Server;
  let baseUrl: string;
  let status: number;
  let received: { url?: string; method?: string; headers: IncomingMessage['headers']; body: string };

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        received = { url: req.url, method: req.method, headers: req.headers, body };
        res.statusCode = status;
        res.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    process.env = env;
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    status = 201;
    process.env = { ...env, COUNTRY_SCHEDULER_URL: baseUrl, COUNTRY_SCHEDULER_API_KEY: 'sync-key' };
  });

  it('posts JSON with the api-key header', async () => {
    await new CountrySchedulerClient().post('userone', { id: 7 });
    expect(received.method).toBe('POST');
    expect(received.url).toBe('/userone');
    expect(received.headers['api-key']).toBe('sync-key');
    expect(received.headers['content-type']).toBe('application/json');
    expect(JSON.parse(received.body)).toEqual({ id: 7 });
  });

  it('appends to a base path with or without a trailing slash', async () => {
    process.env.COUNTRY_SCHEDULER_URL = `${baseUrl}/sync`;
    await new CountrySchedulerClient().post('countryone', {});
    expect(received.url).toBe('/sync/countryone');
    process.env.COUNTRY_SCHEDULER_URL = `${baseUrl}/sync/`;
    await new CountrySchedulerClient().post('countryone', {});
    expect(received.url).toBe('/sync/countryone');
  });

  it('sends no api-key header when none is configured', async () => {
    delete process.env.COUNTRY_SCHEDULER_API_KEY;
    await new CountrySchedulerClient().post('userone', {});
    expect(received.headers['api-key']).toBeUndefined();
  });

  it('fails on a non-2xx answer', async () => {
    status = 401;
    await expect(new CountrySchedulerClient().post('userone', {})).rejects.toMatchObject({
      name: 'CountrySchedulerError',
      statusCode: 401,
    });
  });

  it('fails when the URL is not configured', async () => {
    delete process.env.COUNTRY_SCHEDULER_URL;
    await expect(new CountrySchedulerClient().post('userone', {})).rejects.toBeInstanceOf(
      CountrySchedulerError,
    );
  });
});
