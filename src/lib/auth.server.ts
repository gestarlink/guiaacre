import { createServerFn } from "@tanstack/react-start";
import { SignJWT } from "jose";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { queryOne, execute } from "./db.server";
import { getJwtSecret } from "./jwt-secret.server";
import {
  setTokenCookie,
  clearTokenCookie,
  getTokenFromCookie,
  getUserFromToken,
} from "./auth-utils.server";

const signUpSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((email) => email.toLowerCase()),
    password: z
      .string()
      .min(8)
      .max(72)
      .refine(
        (password) => new TextEncoder().encode(password).byteLength <= 72,
        "A senha deve ocupar no máximo 72 bytes.",
      ),
    name: z.string().trim().min(2).max(100),
  })
  .strict();

const signInSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((email) => email.toLowerCase()),
    password: z
      .string()
      .min(1)
      .max(72)
      .refine(
        (password) => new TextEncoder().encode(password).byteLength <= 72,
        "A senha deve ocupar no máximo 72 bytes.",
      ),
  })
  .strict();

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  avatar_url: string | null;
};

export const signUp = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => signUpSchema.parse(d))
  .handler(async ({ data }) => {
    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM users WHERE lower(email) = ?",
      data.email,
    );
    if (existing) throw new Error("Email já cadastrado");

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(data.password, 10);
    const now = new Date().toISOString();

    await execute(
      "INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'user', ?, ?)",
      id,
      data.email,
      data.name,
      passwordHash,
      now,
      now,
    );

    const token = await new SignJWT({ sub: id, email: data.email, role: "user" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("7d")
      .sign(getJwtSecret());

    setTokenCookie(token);
    return {
      user: { id, email: data.email, name: data.name, role: "user", avatar_url: null },
    };
  });

export const signIn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => signInSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await queryOne<{
      id: string;
      email: string;
      name: string;
      password_hash: string;
      role: string;
      avatar_url: string | null;
    }>(
      "SELECT id, email, name, password_hash, role, avatar_url FROM users WHERE lower(email) = ?",
      data.email,
    );
    if (!user) throw new Error("Email ou senha inválidos");

    const valid = await bcrypt.compare(data.password, user.password_hash);
    if (!valid) throw new Error("Email ou senha inválidos");

    const token = await new SignJWT({ sub: user.id, email: user.email, role: user.role })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("7d")
      .sign(getJwtSecret());

    setTokenCookie(token);
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatar_url: user.avatar_url,
      },
    };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  clearTokenCookie();
  return { ok: true };
});

export const getSessionUser = createServerFn({ method: "GET" }).handler(
  async (): Promise<AuthUser | null> => {
    const token = getTokenFromCookie();
    if (!token) return null;
    return getUserFromToken(token);
  },
);
