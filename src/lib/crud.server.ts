import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { query, queryOne, execute } from "./db.server";
import { requireAdmin, requireUser, getOptionalUser } from "./auth-utils.server";
import type { Business, Category, City, Neighborhood, Review, User } from "./types";

const idSchema = z.string().trim().min(1).max(200);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const httpUrl = z
  .string()
  .trim()
  .url()
  .max(2048)
  .refine((value) => /^https?:\/\//i.test(value), "Informe uma URL HTTP ou HTTPS.");
const optionalHttpUrl = httpUrl.nullable().optional();

const listBusinessesSchema = z
  .object({
    status: z.enum(["approved", "pending", "rejected", "all"]).optional(),
    ownerId: idSchema.optional(),
  })
  .strict()
  .optional();

const businessFieldsSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    category: z.string().trim().min(1).max(100),
    category_id: z.string().trim().min(1).max(100),
    neighborhood: z.string().trim().max(150).optional(),
    neighborhood_id: z.union([
      z.string().trim().min(1).max(150),
      z.number().int().positive(),
    ]),
    whatsapp: z.string().trim().min(8).max(20),
    address: optionalText(200),
    description: optionalText(1000),
    hours: optionalText(250),
    image_url: optionalHttpUrl,
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .strict();

const updateBusinessSchema = z
  .object({
    id: idSchema,
    name: z.string().trim().min(2).max(100).optional(),
    category: z.string().trim().min(1).max(100).optional(),
    category_id: z.string().trim().min(1).max(100).optional(),
    neighborhood: optionalText(150),
    neighborhood_id: z
      .union([z.string().trim().min(1).max(150), z.number().int().positive()])
      .nullable()
      .optional(),
    whatsapp: z.string().trim().min(8).max(20).optional(),
    address: optionalText(200),
    description: optionalText(1000),
    hours: optionalText(250),
    image_url: optionalHttpUrl,
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).some((key) => key !== "id"), "Nenhuma alteração informada.");

const businessModerationSchema = z
  .object({
    id: idSchema,
    status: z.enum(["pending", "approved", "rejected"]).optional(),
    tier: z.enum(["basic", "featured", "premium"]).optional(),
  })
  .strict()
  .refine((data) => data.status !== undefined || data.tier !== undefined);

type NeighborhoodRecord = {
  id: number;
  name: string;
  slug: string;
  city_name: string;
  city_slug: string;
};

async function findNeighborhood(reference: string | number): Promise<NeighborhoodRecord | null> {
  const value = String(reference).trim();
  return queryOne<NeighborhoodRecord>(
    "SELECT n.id, n.name, n.slug, c.name AS city_name, c.slug AS city_slug " +
      "FROM neighborhoods n JOIN cities c ON c.id = n.city_id " +
      "WHERE n.slug = ? OR CAST(n.id AS TEXT) = ? " +
      "ORDER BY CASE WHEN n.slug = ? THEN 0 ELSE 1 END LIMIT 1",
    value,
    value,
    value,
  );
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

async function uniqueBusinessSlug(name: string): Promise<string> {
  const base = slugify(name) || "negocio";
  for (let suffix = 1; suffix <= 1000; suffix += 1) {
    const candidate = suffix === 1 ? base : `${base}-${suffix}`;
    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM businesses WHERE slug = ?",
      candidate,
    );
    if (!existing) return candidate;
  }
  throw new Error("Não foi possível gerar um endereço único para este negócio.");
}

// ---------- Businesses ----------

export const listBusinesses = createServerFn({ method: "GET" })
  .validator((d: unknown) => listBusinessesSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await getOptionalUser();
    let sql = "SELECT * FROM businesses";
    const params: unknown[] = [];
    const conditions: string[] = [];

    if (data?.ownerId) {
      if (!user || (user.role !== "admin" && data.ownerId !== user.id)) {
        throw new Error("Acesso negado");
      }
      conditions.push("owner_id = ?");
      params.push(data.ownerId);
    } else if (!user || user.role !== "admin") {
      if (data?.status && data.status !== "approved" && data.status !== "all") {
        throw new Error("Acesso negado");
      }
      conditions.push("status = 'approved'");
    }
    if (data?.status && data.status !== "all") {
      conditions.push("status = ?");
      params.push(data.status);
    }
    if (conditions.length) sql += " WHERE " + conditions.join(" AND ");
    sql += " ORDER BY created_at DESC";

    return query(sql, ...params);
  });

export const getBusiness = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ id: idSchema }).strict().parse(d))
  .handler(async ({ data }) => {
    const business = await queryOne<Business>(
      "SELECT * FROM businesses WHERE id = ? OR slug = ? ORDER BY CASE WHEN id = ? THEN 0 ELSE 1 END LIMIT 1",
      data.id,
      data.id,
      data.id,
    );
    if (!business) return null;

    const user = await getOptionalUser();
    const canViewPrivate =
      !!user && (user.role === "admin" || user.id === business.owner_id);
    if (business.status !== "approved" && !canViewPrivate) return null;
    return business;
  });

export const createBusiness = createServerFn({ method: "POST" })
  .validator((d: unknown) => businessFieldsSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const neighborhood = await findNeighborhood(data.neighborhood_id);
    if (!neighborhood) throw new Error("Bairro inválido ou sem município associado.");

    const id = crypto.randomUUID();
    const slug = await uniqueBusinessSlug(data.name);
    const now = new Date().toISOString();
    await execute(
      "INSERT INTO businesses " +
        "(id, owner_id, name, slug, category, category_id, city, city_id, neighborhood, neighborhood_id, " +
        "address, description, hours, whatsapp, image_url, latitude, longitude, source, status, highlight, tier, created_at, updated_at) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, 0, 'basic', ?, ?)",
      id,
      user.id,
      data.name,
      slug,
      data.category,
      data.category_id,
      neighborhood.city_name,
      neighborhood.city_slug,
      neighborhood.name,
      neighborhood.slug,
      data.address ?? null,
      data.description ?? null,
      data.hours ?? null,
      data.whatsapp.replace(/\D/g, ""),
      data.image_url ?? null,
      data.latitude ?? null,
      data.longitude ?? null,
      user.role === "admin" ? "approved" : "pending",
      now,
      now,
    );
    return { id, slug };
  });

export const updateBusiness = createServerFn({ method: "POST" })
  .validator((d: unknown) => updateBusinessSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const existing = await queryOne<{ id: string; owner_id: string }>(
      "SELECT id, owner_id FROM businesses WHERE id = ? OR slug = ?",
      data.id,
      data.id,
    );
    if (!existing) throw new Error("Negócio não encontrado");
    if (existing.owner_id !== user.id && user.role !== "admin") throw new Error("Acesso negado");

    const patch: Record<string, unknown> = {};
    for (const key of [
      "name",
      "category",
      "category_id",
      "neighborhood",
      "whatsapp",
      "address",
      "description",
      "hours",
      "image_url",
      "latitude",
      "longitude",
    ] as const) {
      if (data[key] !== undefined) patch[key] = data[key];
    }

    if (data.neighborhood_id !== undefined) {
      if (data.neighborhood_id === null) {
        patch.neighborhood = null;
        patch.neighborhood_id = null;
      } else {
        const neighborhood = await findNeighborhood(data.neighborhood_id);
        if (!neighborhood) throw new Error("Bairro inválido ou sem município associado.");
        patch.neighborhood = neighborhood.name;
        patch.neighborhood_id = neighborhood.slug;
        patch.city = neighborhood.city_name;
        patch.city_id = neighborhood.city_slug;
      }
    }

    patch.updated_at = new Date().toISOString();
    const entries = Object.entries(patch);
    const setClause = entries.map(([column]) => `${column} = ?`).join(", ");
    await execute(
      `UPDATE businesses SET ${setClause} WHERE id = ?`,
      ...entries.map(([, value]) => value),
      existing.id,
    );
    return { ok: true };
  });

export const moderateBusiness = createServerFn({ method: "POST" })
  .validator((d: unknown) => businessModerationSchema.parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM businesses WHERE id = ? OR slug = ?",
      data.id,
      data.id,
    );
    if (!existing) throw new Error("Negócio não encontrado");

    const updates: string[] = [];
    const values: unknown[] = [];
    if (data.status !== undefined) {
      updates.push("status = ?");
      values.push(data.status);
    }
    if (data.tier !== undefined) {
      updates.push("tier = ?", "highlight = ?");
      values.push(data.tier, data.tier === "basic" ? 0 : 1);
    }
    updates.push("updated_at = ?");
    values.push(new Date().toISOString(), existing.id);
    await execute(`UPDATE businesses SET ${updates.join(", ")} WHERE id = ?`, ...values);
    return { ok: true };
  });

export const deleteBusiness = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: idSchema }).strict().parse(d))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const existing = await queryOne<{ id: string; owner_id: string }>(
      "SELECT id, owner_id FROM businesses WHERE id = ? OR slug = ?",
      data.id,
      data.id,
    );
    if (!existing) throw new Error("Negócio não encontrado");
    if (existing.owner_id !== user.id && user.role !== "admin") throw new Error("Acesso negado");
    await execute("DELETE FROM businesses WHERE id = ?", existing.id);
    return { ok: true };
  });

// ---------- Categories ----------

export const listCategories = createServerFn({ method: "GET" }).handler(async () => {
  return query<Category>("SELECT * FROM categories ORDER BY name");
});

export const createCategory = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          name: z.string().trim().min(2).max(100),
          slug: z.string().trim().min(1).max(120),
          description: optionalText(500),
          icon: optionalText(120),
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute(
      "INSERT INTO categories (name, slug, description, icon) VALUES (?, ?, ?, ?)",
      data.name,
      data.slug,
      data.description || null,
      data.icon || null,
    );
    return { ok: true };
  });

export const updateCategory = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          id: z.number().int().positive(),
          name: z.string().trim().min(2).max(100),
          slug: z.string().trim().min(1).max(120),
          description: optionalText(500),
          icon: optionalText(120),
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute(
      "UPDATE categories SET name = ?, slug = ?, description = ?, icon = ? WHERE id = ?",
      data.name,
      data.slug,
      data.description || null,
      data.icon || null,
      data.id,
    );
    return { ok: true };
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.number().int().positive() }).strict().parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute("DELETE FROM categories WHERE id = ?", data.id);
    return { ok: true };
  });

// ---------- Cities ----------

export const listCities = createServerFn({ method: "GET" }).handler(async () => {
  return query<City>("SELECT * FROM cities ORDER BY name");
});

export const createCity = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          name: z.string().trim().min(2).max(100),
          slug: z.string().trim().min(1).max(120),
          state: z.string().trim().length(2).optional(),
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute(
      "INSERT INTO cities (name, slug, state) VALUES (?, ?, ?)",
      data.name,
      data.slug,
      data.state || "AC",
    );
    return { ok: true };
  });

export const updateCity = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          id: z.number().int().positive(),
          name: z.string().trim().min(2).max(100),
          slug: z.string().trim().min(1).max(120),
          state: z.string().trim().length(2).optional(),
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute(
      "UPDATE cities SET name = ?, slug = ?, state = ? WHERE id = ?",
      data.name,
      data.slug,
      data.state || "AC",
      data.id,
    );
    return { ok: true };
  });

export const deleteCity = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.number().int().positive() }).strict().parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute("DELETE FROM cities WHERE id = ?", data.id);
    return { ok: true };
  });

// ---------- Neighborhoods ----------

export const listNeighborhoods = createServerFn({ method: "GET" })
  .validator(
    (d: unknown) =>
      z
        .object({ cityId: z.number().int().positive().optional() })
        .strict()
        .optional()
        .parse(d),
  )
  .handler(async ({ data }) => {
    let sql =
      "SELECT n.*, c.name AS city, c.slug AS city_slug " +
      "FROM neighborhoods n LEFT JOIN cities c ON c.id = n.city_id";
    const params: unknown[] = [];
    if (data?.cityId) {
      sql += " WHERE n.city_id = ?";
      params.push(data.cityId);
    }
    sql += " ORDER BY n.name";
    return query<Neighborhood & { city: string | null; city_slug: string | null }>(sql, ...params);
  });

export const createNeighborhood = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          name: z.string().trim().min(2).max(100),
          slug: z.string().trim().min(1).max(120),
          city_id: z.number().int().positive(),
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute(
      "INSERT INTO neighborhoods (name, slug, city_id) VALUES (?, ?, ?)",
      data.name,
      data.slug,
      data.city_id,
    );
    return { ok: true };
  });

export const updateNeighborhood = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          id: z.number().int().positive(),
          name: z.string().trim().min(2).max(100),
          slug: z.string().trim().min(1).max(120),
          city_id: z.number().int().positive(),
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute(
      "UPDATE neighborhoods SET name = ?, slug = ?, city_id = ? WHERE id = ?",
      data.name,
      data.slug,
      data.city_id,
      data.id,
    );
    return { ok: true };
  });

export const deleteNeighborhood = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.number().int().positive() }).strict().parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute("DELETE FROM neighborhoods WHERE id = ?", data.id);
    return { ok: true };
  });

// ---------- Reviews ----------

export const listReviews = createServerFn({ method: "GET" })
  .validator(
    (d: unknown) =>
      z.object({ businessId: idSchema.optional() }).strict().optional().parse(d),
  )
  .handler(async ({ data }) => {
    const user = await getOptionalUser();
    if (!data?.businessId) {
      if (user?.role !== "admin") throw new Error("Acesso negado");
    }

    let businessId = data?.businessId;
    if (businessId) {
      const business = await queryOne<{ id: string; owner_id: string; status: string }>(
        "SELECT id, owner_id, status FROM businesses WHERE id = ? OR slug = ?",
        businessId,
        businessId,
      );
      if (!business) return [];
      const canSeePrivate =
        !!user && (user.role === "admin" || business.owner_id === user.id);
      if (business.status !== "approved" && !canSeePrivate) return [];
      businessId = business.id;
    }

    let sql =
      "SELECT r.*, u.name as user_name FROM reviews r LEFT JOIN users u ON r.user_id = u.id";
    const params: unknown[] = [];
    if (businessId) {
      sql += " WHERE r.business_id = ?";
      params.push(businessId);
    }
    sql += " ORDER BY r.created_at DESC";
    return query<Review & { user_name: string | null }>(sql, ...params);
  });

export const createReview = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          business_id: idSchema,
          rating: z.number().int().min(1).max(5),
          comment: z.string().trim().max(2000).optional(),
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    const user = await requireUser();
    const business = await queryOne<{ id: string; status: string }>(
      "SELECT id, status FROM businesses WHERE id = ? OR slug = ?",
      data.business_id,
      data.business_id,
    );
    if (!business || business.status !== "approved") {
      throw new Error("Este negócio ainda não pode receber avaliações.");
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await execute(
      "INSERT INTO reviews (id, business_id, user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      id,
      business.id,
      user.id,
      data.rating,
      data.comment || null,
      now,
    );
    return { ok: true };
  });

export const deleteReview = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: idSchema }).strict().parse(d))
  .handler(async ({ data }) => {
    await requireAdmin();
    await execute("DELETE FROM reviews WHERE id = ?", data.id);
    return { ok: true };
  });

// ---------- Favorites ----------

export const listFavorites = createServerFn({ method: "GET" })
  .handler(async () => {
    const user = await requireUser();
    return query<{
      id: string;
      user_id: string;
      business_id: string;
      created_at: string;
      business_name: string;
      business_slug: string;
      image_url: string | null;
    }>(
      "SELECT f.*, b.name as business_name, b.slug as business_slug, b.image_url FROM favorites f JOIN businesses b ON f.business_id = b.id WHERE f.user_id = ? ORDER BY f.created_at DESC",
      user.id,
    );
  });

export const toggleFavorite = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ business_id: idSchema }).strict().parse(d))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const business = await queryOne<{ id: string; status: string }>(
      "SELECT id, status FROM businesses WHERE id = ? OR slug = ?",
      data.business_id,
      data.business_id,
    );
    if (!business || business.status !== "approved") {
      throw new Error("Este negócio não está disponível.");
    }
    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM favorites WHERE user_id = ? AND business_id = ?",
      user.id,
      business.id,
    );
    if (existing) {
      await execute("DELETE FROM favorites WHERE id = ?", existing.id);
      return { favorited: false };
    }
    const id = crypto.randomUUID();
    await execute(
      "INSERT INTO favorites (id, user_id, business_id, created_at) VALUES (?, ?, ?, ?)",
      id,
      user.id,
      business.id,
      new Date().toISOString(),
    );
    return { favorited: true };
  });

// ---------- Analytics ----------

export const createAnalyticsEvent = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          event: z.enum([
            "page_view",
            "business_view",
            "whatsapp_click",
            "phone_click",
            "map_click",
            "favorite_add",
            "share_click",
            "category_click",
            "search",
          ]),
          business_id: idSchema.nullable().optional(),
          metadata: z.string().max(10000).optional(),
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    const user = await getOptionalUser();
    await execute(
      "INSERT INTO analytics_events (event, business_id, user_id, metadata, created_at) VALUES (?, ?, ?, ?, ?)",
      data.event,
      data.business_id || null,
      user?.id || null,
      data.metadata || null,
      new Date().toISOString(),
    );
    return { ok: true };
  });

// ---------- Profile ----------

export const getProfile = createServerFn({ method: "GET" }).handler(async () => {
  const user = await requireUser();
  return queryOne<
    Pick<User, "id" | "email" | "name" | "avatar_url" | "role" | "created_at">
  >(
    "SELECT id, email, name, avatar_url, role, created_at FROM users WHERE id = ?",
    user.id,
  );
});

export const updateProfile = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({
          name: z.string().trim().min(2).max(100).optional(),
          avatar_url: optionalHttpUrl,
        })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    const user = await requireUser();
    const updates: string[] = [];
    const vals: unknown[] = [];
    if (data.name !== undefined) {
      updates.push("name = ?");
      vals.push(data.name);
    }
    if (data.avatar_url !== undefined) {
      updates.push("avatar_url = ?");
      vals.push(data.avatar_url);
    }
    if (updates.length === 0) return { ok: true };
    updates.push("updated_at = ?");
    vals.push(new Date().toISOString());
    vals.push(user.id);
    await execute(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, ...vals);
    return { ok: true };
  });

// ---------- Admin: users ----------

export const listUsers = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return query<Pick<User, "id" | "email" | "name" | "avatar_url" | "role" | "created_at">>(
    "SELECT id, email, name, avatar_url, role, created_at FROM users ORDER BY created_at DESC",
  );
});

export const updateUserRole = createServerFn({ method: "POST" })
  .validator(
    (d: unknown) =>
      z
        .object({ id: idSchema, role: z.enum(["admin", "owner", "user"]) })
        .strict()
        .parse(d),
  )
  .handler(async ({ data }) => {
    const actor = await requireAdmin();
    if (actor.id === data.id && data.role !== "admin") {
      throw new Error("Não é possível remover o próprio acesso administrativo.");
    }
    await execute(
      "UPDATE users SET role = ?, updated_at = ? WHERE id = ?",
      data.role,
      new Date().toISOString(),
      data.id,
    );
    return { ok: true };
  });

export const deleteUser = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: idSchema }).strict().parse(d))
  .handler(async ({ data }) => {
    const actor = await requireAdmin();
    if (actor.id === data.id) throw new Error("Não é possível excluir o próprio usuário.");
    await execute("DELETE FROM users WHERE id = ?", data.id);
    return { ok: true };
  });
