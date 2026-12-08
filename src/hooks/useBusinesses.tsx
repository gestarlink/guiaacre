import { useEffect, useState, useCallback } from "react";
import { listBusinesses } from "@/lib/crud.server";
import { withTimeout } from "@/lib/async";

export type BusinessTier = "basic" | "featured" | "premium";

export type DBBusiness = {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  category_id: string;
  neighborhood: string;
  neighborhood_id: string;
  address: string | null;
  phone: string | null;
  description: string | null;
  hours: string | null;
  whatsapp: string | null;
  image_url: string | null;
  highlight: boolean;
  tier: BusinessTier;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  latitude: number | null;
  longitude: number | null;
};

export function useBusinesses(filter?: {
  status?: "approved" | "pending" | "all";
  ownerId?: string;
}) {
  const [data, setData] = useState<DBBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const status = filter?.status;
  const ownerId = filter?.ownerId;

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const rows = await withTimeout(
        listBusinesses({
          data: status === undefined && ownerId === undefined ? undefined : { status, ownerId },
        }),
        10_000,
        "A consulta dos negócios demorou mais que o esperado.",
      );
      setData((rows as DBBusiness[]) ?? []);
    } catch (cause) {
      console.error("Não foi possível carregar os negócios do GuiaAcre.", cause);
      setData([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [status, ownerId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return { data, loading, error, refetch: fetchAll };
}
