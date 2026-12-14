import { afterEach, describe, expect, it, vi } from 'vitest';
describe('Mobile Hosting', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  it.each([
    ['true', true, '/'],
    ['false', false, '/mobile'],
  ] as const)('mode %s', async (flag, active, path) => {
    vi.stubEnv('VITE_JAPANFLOW_MOBILE_HOSTING', flag);
    vi.resetModules();
    const config = await import('./mobileWebHosting');
    expect(config.isMobileHosting).toBe(active);
    expect(config.mobileWebHomePath).toBe(path);
  });
});
