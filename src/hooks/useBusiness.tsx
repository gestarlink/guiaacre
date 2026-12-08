import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getBusiness, listBusinesses } from "@/lib/crud.server";
import { withTimeout } from "@/lib/async";
import type { DBBusiness } from "@/hooks/useBusinesses";

export function useBusiness(id: string) {
  const [business, setBusiness] = useState<DBBusiness | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const doGet = useServerFn(getBusiness);
  const doList = useServerFn(listBusinesses);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);

    const load = async () => {
      let result: DBBusiness | null = null;
      let requestFailed = false;

      try {
        result = (await withTimeout(
          doGet({ data: { id } }),
          10_000,
          "A consulta do negócio demorou mais que o esperado.",
        )) as DBBusiness | null;
      } catch (cause) {
        requestFailed = true;
        console.error("Não foi possível abrir o negócio pelo identificador direto.", cause);
      }

      if (!result) {
        try {
          const rows = await withTimeout(
            doList({ data: undefined }),
            7_000,
            "A busca de negócios demorou mais que o esperado.",
          );
          result = ((rows as DBBusiness[]) ?? []).find((row) => row.id === id) ?? null;
        } catch (cause) {
          requestFailed = true;
          console.error("Não foi possível localizar o negócio na lista pública.", cause);
        }
      }

      if (!active) return;
      setBusiness(result);
      setError(requestFailed && !result);
      setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [attempt, doGet, doList, id]);

  return { business, loading, error, retry: () => setAttempt((current) => current + 1) };
}
