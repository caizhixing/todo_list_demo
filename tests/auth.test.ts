import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "../src/features/auth/crypto.ts";
import {
  validateAuthCredentials,
  validatePassword,
  validateUsername,
} from "../src/features/auth/validation.ts";

describe("password scrypt hashing", () => {
  it("hashes passwords with random salts and verifies accurately", async () => {
    const hash1 = await hashPassword("secret_pass_123");
    const hash2 = await hashPassword("secret_pass_123");

    assert.notEqual(hash1, hash2);
    assert.equal(hash1.startsWith("scrypt$"), true);
    assert.equal(await verifyPassword("secret_pass_123", hash1), true);
    assert.equal(await verifyPassword("secret_pass_123", hash2), true);
    assert.equal(await verifyPassword("wrong_pass_123", hash1), false);
  });

  it("returns false safely for malformed stored hashes", async () => {
    assert.equal(await verifyPassword("secret_pass_123", "plain_text"), false);
    assert.equal(await verifyPassword("secret_pass_123", "scrypt$short$abc"), false);
  });
});

describe("session token hashing", () => {
  it("generates unique random tokens and deterministic SHA-256 digests", () => {
    const t1 = generateSessionToken();
    const t2 = generateSessionToken();

    assert.notEqual(t1, t2);
    assert.equal(t1.length >= 32, true);

    const h1 = hashSessionToken(t1);
    assert.equal(h1, hashSessionToken(t1));
    assert.notEqual(h1, t1);
    assert.equal(h1.length, 64);
  });
});

describe("auth credential validation", () => {
  it("validates username rules", () => {
    assert.deepEqual(validateUsername("  alice_01 "), { ok: true, username: "alice_01" });
    assert.equal(validateUsername("ab").ok, false);
    assert.equal(validateUsername("bad-name!").ok, false);
    assert.equal(validateUsername(123).ok, false);
  });

  it("validates password rules without trimming spaces", () => {
    assert.deepEqual(validatePassword("  1234  "), { ok: true, password: "  1234  " });
    assert.equal(validatePassword("12345").ok, false);
    assert.equal(validatePassword(null).ok, false);
  });

  it("validates combined credential payloads", () => {
    assert.deepEqual(
      validateAuthCredentials({ username: "bob_99", password: "password123" }),
      { ok: true, username: "bob_99", password: "password123" },
    );
    assert.equal(validateAuthCredentials({ username: "bob", password: "123" }).ok, false);
    assert.equal(validateAuthCredentials(null).ok, false);
  });
});
