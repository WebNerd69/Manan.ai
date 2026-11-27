import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { requireEnv } from "@/app/config/env.config";

function encryptionKey(): Buffer {
    const value = requireEnv("TOKEN_ENCRYPTION_KEY");
    const key = /^[0-9a-fA-F]{64}$/u.test(value)
        ? Buffer.from(value, "hex")
        : Buffer.from(value, "base64");
    if (key.length !== 32)
        throw new Error("TOKEN_ENCRYPTION_KEY must encode exactly 32 bytes");
    return key;
}

export function encryptToken(value: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return [
        iv.toString("base64url"),
        cipher.getAuthTag().toString("base64url"),
        encrypted.toString("base64url"),
    ].join(".");
}

export function decryptToken(value: string): string {
    const [ivPart, tagPart, bodyPart] = value.split(".");
    if (!ivPart || !tagPart || !bodyPart)
        throw new Error("Stored OAuth token is malformed");
    const decipher = createDecipheriv(
        "aes-256-gcm",
        encryptionKey(),
        Buffer.from(ivPart, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    return Buffer.concat([
        decipher.update(Buffer.from(bodyPart, "base64url")),
        decipher.final(),
    ]).toString("utf8");
}
