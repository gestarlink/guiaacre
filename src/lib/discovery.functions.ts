import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "./auth-utils.server";

const pausedMessage =
  "A importação automática de dados do Google Places está pausada. Cadastre o negócio manualmente.";

export const searchPlaces = createServerFn({ method: "POST" })
  .validator(
    (data: unknown) =>
      z
        .object({
          query: z.string().trim().min(1).max(160),
          city: z.string().trim().max(100).optional(),
        })
        .strict()
        .parse(data),
  )
  .handler(async () => {
    await requireAdmin();
    throw new Error(pausedMessage);
  });

export const getPlaceDetails = createServerFn({ method: "POST" })
  .validator(
    (data: unknown) =>
      z.object({ placeId: z.string().trim().min(1).max(200) }).strict().parse(data),
  )
  .handler(async () => {
    await requireAdmin();
    throw new Error(pausedMessage);
  });

export const importPlace = createServerFn({ method: "POST" })
  .validator(
    (data: unknown) =>
      z
        .object({
          placeId: z.string().trim().min(1).max(200),
          force: z.boolean().optional(),
        })
        .strict()
        .parse(data),
  )
  .handler(async () => {
    await requireAdmin();
    throw new Error(pausedMessage);
  });
