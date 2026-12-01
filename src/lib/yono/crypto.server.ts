import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import type { Sql } from "@/lib/db";

let cached: Buffer | null = null;

export async function vaultKey(sql: Sql): Promise<Buffer> {
  if (cached?.length === 32) return cached;
  const rows = await sql<{ value: string }>`select value from app_kv where key = 'vault'`;
  if (rows[0]?.value) {
    const key = Buffer.from(rows[0].value, "base64");
    if (key.length === 32) {
      cached = key;
      return key;
    }
  }
  const fresh = randomBytes(32).toString("base64");
  await sql`insert into app_kv (key, value) values ('vault', ${fresh}) on conflict (key) do nothing`;
  const again = await sql<{ value: string }>`select value from app_kv where key = 'vault'`;
  const key = Buffer.from(again[0]?.value ?? "", "base64");
  if (key.length !== 32) throw new Error("Could not start encryption.");
  cached = key;
  return key;
}

export function encryptAccount(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${enc.toString("base64")}`;
}

export function decryptAccount(payload: string, key: Buffer): string {
  const [ivB, tagB, dataB] = payload.split(".");
  if (!ivB || !tagB || !dataB) throw new Error("Stored account could not be read.");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB, "base64"));
  decipher.setAuthTag(Buffer.from(tagB, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export function accountHmac(plain: string, key: Buffer): string {
  return createHmac("sha256", key).update(plain).digest("hex");
}
