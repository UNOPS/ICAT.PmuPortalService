import { Injectable } from '@nestjs/common';
import * as http from 'http';
import * as https from 'https';

const REQUEST_TIMEOUT_MS = 15_000;

export class CountrySchedulerError extends Error {
  constructor(message: string, readonly statusCode?: number) {
    super(message);
    this.name = 'CountrySchedulerError';
  }
}

// Plain http/https: the image runs Node 16, which has no global fetch.
@Injectable()
export class CountrySchedulerClient {
  async post(path: string, body: unknown): Promise<void> {
    const base = process.env.COUNTRY_SCHEDULER_URL;
    if (!base) {
      throw new CountrySchedulerError('COUNTRY_SCHEDULER_URL is not set');
    }
    const url = new URL(path, base.endsWith('/') ? base : `${base}/`);
    const payload = JSON.stringify(body);
    const headers: http.OutgoingHttpHeaders = {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(payload),
    };
    const apiKey = process.env.COUNTRY_SCHEDULER_API_KEY;
    if (apiKey) {
      headers['api-key'] = apiKey;
    }

    const statusCode = await new Promise<number>((resolve, reject) => {
      const transport = url.protocol === 'https:' ? https : http;
      const request = transport.request(
        url,
        { method: 'POST', headers, timeout: REQUEST_TIMEOUT_MS },
        (response) => {
          response.resume();
          response.on('end', () => resolve(response.statusCode ?? 0));
          response.on('error', reject);
        },
      );
      request.on('timeout', () =>
        request.destroy(new CountrySchedulerError('Country Scheduler timed out')),
      );
      request.on('error', reject);
      request.end(payload);
    });

    if (statusCode < 200 || statusCode >= 300) {
      throw new CountrySchedulerError(
        `Country Scheduler answered ${statusCode}`,
        statusCode,
      );
    }
  }
}
