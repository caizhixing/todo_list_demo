import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/*
 * 密码学工具模块（零第三方依赖，全部使用 Node.js 内置 node:crypto）。
 *
 * 安全要点：
 *   1. 密码哈希用异步 scrypt（不阻塞 Node 事件循环）+ 每个密码独立的 16 字节随机盐；
 *   2. 校验哈希必须用 timingSafeEqual（常量时间比较），防止时序侧信道攻击；
 *   3. Session Token 用 32 字节密码学随机数发给浏览器 Cookie，数据库只存其 SHA-256 哈希。
 */

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_COST = 16_384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;

function scryptAsync(password: string, saltHex: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      saltHex,
      SCRYPT_KEY_LENGTH,
      {
        N: SCRYPT_COST,
        r: SCRYPT_BLOCK_SIZE,
        p: SCRYPT_PARALLELIZATION,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

/** 生成加盐 scrypt 密码哈希，格式为 `scrypt$<saltHex>$<derivedHex>`。 */
export async function hashPassword(password: string): Promise<string> {
  const saltHex = randomBytes(16).toString("hex");
  const derivedKey = await scryptAsync(password, saltHex);
  return `scrypt$${saltHex}$${derivedKey.toString("hex")}`;
}

/** 校验明文密码是否与存储的 scrypt 哈希匹配（使用常量时间比较）。 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");

  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, saltHex, expectedHex] = parts;

  if (!saltHex || !expectedHex || expectedHex.length !== SCRYPT_KEY_LENGTH * 2) {
    return false;
  }

  const expectedBuffer = Buffer.from(expectedHex, "hex");

  if (expectedBuffer.length !== SCRYPT_KEY_LENGTH) {
    return false;
  }

  const actualBuffer = await scryptAsync(password, saltHex);
  return timingSafeEqual(actualBuffer, expectedBuffer);
}

/** 生成 256-bit 密码学安全随机 Session Token（base64url 编码，放进 HttpOnly Cookie）。 */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** 对原始 Session Token 做 SHA-256 摘要，数据库中只存摘要值。 */
export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}
