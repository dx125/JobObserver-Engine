export interface Logger {
  info(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, meta?: Record<string, unknown>): void;
}

export class ConsoleLogger implements Logger {
  constructor(private readonly prefix: string) {}
  info(msg: string, meta?: Record<string, unknown>): void {
    console.log(`[${this.prefix}] ${msg}`, meta ?? '');
  }
  warn(msg: string, meta?: Record<string, unknown>): void {
    console.warn(`[${this.prefix}] ${msg}`, meta ?? '');
  }
  error(msg: string, meta?: Record<string, unknown>): void {
    console.error(`[${this.prefix}] ${msg}`, meta ?? '');
  }
}
