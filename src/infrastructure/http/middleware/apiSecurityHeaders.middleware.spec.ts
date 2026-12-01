import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { apiSecurityHeadersMiddleware } from './apiSecurityHeaders.middleware.js';

describe('API security headers middleware', () => {
  it('applies a safe default before invoking the next handler', () => {
    const headers = new Map<string, string>();
    const setHeader = vi.fn((key: string, value: string) => headers.set(key, value));
    const response = { setHeader } as unknown as Response;
    const next = vi.fn(() => {
      expect(Object.fromEntries(headers)).toEqual({
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
      });
    });

    apiSecurityHeadersMiddleware({} as Request, response, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('permits an explicit route-specific header to override the default', () => {
    const headers = new Map<string, string>();
    const response = {
      setHeader: (key: string, value: string) => headers.set(key, value),
    } as unknown as Response;

    apiSecurityHeadersMiddleware({} as Request, response, () => {
      response.setHeader('Cache-Control', 'private, no-store');
    });

    expect(headers.get('Cache-Control')).toBe('private, no-store');
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
  });
});
