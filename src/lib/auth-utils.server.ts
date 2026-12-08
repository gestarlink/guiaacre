import { setCookie, getCookie } from "@tanstack/react-start/server";
import { jwtVerify } from "jose";
import { queryOne } from "./db.server";
import { getJwtSecret } from "./jwt-secret.server";
import type { AuthUser } from "./auth.server";

export function setTokenCookie(token: string) {
  setCookie("guiaacre_token", token, {
    path: "/",
    maxAge: 604800,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
  });
}

export function clearTokenCookie() {
  setCookie("guiaacre_token", "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
  });
}

export function getTokenFromCookie(): string | null {
  try {
    return getCookie("guiaacre_token") || null;
  } catch {
    return null;
  }
}

export async function getUserFromToken(token: string): Promise<AuthUser | null> {
  let userId: string;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (typeof payload.sub !== "string") return null;
    userId = payload.sub;
  } catch {
    return null;
  }

  return queryOne<AuthUser>(
    "SELECT id, email, name, role, avatar_url FROM users WHERE id = ?",
    userId,
  );
}

export async function requireAdmin(): Promise<AuthUser> {
  const token = getTokenFromCookie();
  if (!token) throw new Error("Não autenticado");
  const user = await getUserFromToken(token);
  if (!user) throw new Error("Token inválido");
  if (user.role !== "admin") throw new Error("Acesso negado");
  return user;
}

export async function requireUser(): Promise<AuthUser> {
  const token = getTokenFromCookie();
  if (!token) throw new Error("Não autenticado");
  const user = await getUserFromToken(token);
  if (!user) throw new Error("Token inválido");
  return user;
}

export async function getOptionalUser(): Promise<AuthUser | null> {
  const token = getTokenFromCookie();
  if (!token) return null;
  return getUserFromToken(token);
}
