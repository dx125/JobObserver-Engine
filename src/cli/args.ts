// Minimal "--name value" / "--name=value" parsing for the CLI entry points.

export function parseFlags(argv: string[], booleans: string[] = []): Map<string, string> {
  const flags = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) throw new Error(`Unexpected argument: ${a}`);
    const eq = a.indexOf('=');
    if (eq >= 0) {
      flags.set(a.slice(2, eq), a.slice(eq + 1));
    } else if (booleans.includes(a.slice(2))) {
      flags.set(a.slice(2), 'true');
    } else {
      const value = argv[++i];
      if (value === undefined) throw new Error(`${a} expects a value`);
      flags.set(a.slice(2), value);
    }
  }
  return flags;
}

export function assertKnown(flags: Map<string, string>, known: string[]): void {
  for (const name of flags.keys()) {
    if (!known.includes(name)) throw new Error(`Unknown option: --${name}`);
  }
}

export function positiveInt(flags: Map<string, string>, name: string): number | null {
  const raw = flags.get(name);
  if (raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} must be a positive integer`);
  return n;
}

/** The --now flag fixes the clock; without it the system time is used. */
export function clockFrom(flags: Map<string, string>): () => Date {
  const raw = flags.get('now');
  if (raw === undefined) return () => new Date();
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) throw new Error('--now must be an ISO 8601 date or timestamp');
  return () => new Date(ms);
}
