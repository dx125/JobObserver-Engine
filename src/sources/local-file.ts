// Every source reads its payload from a local file named in the instance config.

import { access, readFile } from 'node:fs/promises';
import type { HealthStatus } from '../domain/index.js';
import type { ConnectorContext } from './connector.js';

export function requireString(ctx: ConnectorContext, key: string): string {
  const value = ctx.config[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Instance ${ctx.instance_key} is missing config.${key}`);
  }
  return value;
}

export function readSourceFile(ctx: ConnectorContext): Promise<string> {
  return readFile(requireString(ctx, 'file'), 'utf8');
}

export async function fileHealth(ctx: ConnectorContext): Promise<HealthStatus> {
  try {
    await access(requireString(ctx, 'file'));
    return { ok: true, checked_at: new Date().toISOString() };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      checked_at: new Date().toISOString(),
    };
  }
}
