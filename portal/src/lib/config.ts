import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

// Settings come from the environment (Vercel project settings, or .env.local).
// For local development, OUTREACH_ENV_FILE / *_FILE settings point at the files the n8n deploy already uses,
// so secrets are never copied between files.
let fileEnv: Record<string, string> | null = null;
function fromEnvFile(name: string): string | undefined {
  const file = process.env.OUTREACH_ENV_FILE;
  if (!file) return undefined;
  if (!fileEnv) {
    fileEnv = {};
    for (const line of readFileSync(path.resolve(/*turbopackIgnore: true*/ process.cwd(), file), "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) fileEnv[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
  }
  return fileEnv[name];
}

export function setting(name: string): string {
  const direct = process.env[name] ?? fromEnvFile(name);
  if (direct) return direct.replace(/\\n/g, "\n");
  const file = process.env[`${name}_FILE`];
  if (file) return readFileSync(path.resolve(/*turbopackIgnore: true*/ process.cwd(), file), "utf8").trim();
  throw new Error(`Missing setting ${name}`);
}

export function optional(name: string): string | undefined {
  try { return setting(name); } catch { return undefined; }
}
