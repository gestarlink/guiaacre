import { useEffect, useState, useCallback } from "react";
import { listNeighborhoods } from "@/lib/crud.server";
import type { Neighborhood } from "@/lib/types";
import { withTimeout } from "@/lib/async";

export type DBNeighborhood = Neighborhood;

export function useNeighborhoods() {
  const [data, setData] = useState<DBNeighborhood[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const rows = await withTimeout(
        listNeighborhoods(),
        10_000,
        "A consulta dos bairros demorou mais que o esperado.",
      );
      setData((rows as DBNeighborhood[]) ?? []);
    } catch (cause) {
      console.error("Não foi possível carregar os bairros do GuiaAcre.", cause);
      setData([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return { data, loading, error, refetch: fetchAll };
}
