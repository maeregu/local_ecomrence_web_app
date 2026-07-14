import { describe, it, expect } from 'vitest';
import { ApiError, NetworkError } from './apiClient.js';

describe('apiClient errors', () => {
  it('ApiError carries status and data', () => {
    const err = new ApiError('Nope', { status: 403, data: { code: 'FORBIDDEN' }, code: 'FORBIDDEN' });
    expect(err.name).toBe('ApiError');
    expect(err.status).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
  });

  it('NetworkError has default message', () => {
    const err = new NetworkError();
    expect(err.name).toBe('NetworkError');
    expect(err.message).toMatch(/unable to reach/i);
  });
});
