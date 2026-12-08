import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, ClipboardList, MapPin, Store } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/descoberta")({
  head: () => ({ meta: [{ title: "Cadastro em campo — GuiaAcre" }] }),
  component: FieldRegistrationPage,
});

function FieldRegistrationPage() {
  return (
    <AdminShell
      title="Cadastro em campo"
      subtitle="Registre negócios com informações coletadas diretamente pela equipe."
      actions={
        <Button asChild>
          <Link to="/admin/empresas/nova">Novo cadastro</Link>
        </Button>
      }
    >
      <div className="mx-auto max-w-4xl space-y-5">
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
            Importação automática pausada
          </p>
          <h2 className="mt-2 font-display text-xl font-bold">
            As fichas existentes continuam no GuiaAcre
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Novos negócios devem ser cadastrados manualmente pela equipe. Esse fluxo evita criar
            fichas novas automaticamente a partir de fontes externas e permite revisar cada
            informação antes de publicar.
          </p>
          <Button asChild className="mt-5">
            <Link to="/admin/empresas/nova">
              <Store className="mr-2 h-4 w-4" />
              Cadastrar negócio manualmente
            </Link>
          </Button>
        </section>

        <div className="grid gap-4 sm:grid-cols-3">
          <Step
            icon={<MapPin className="h-5 w-5" />}
            number="01"
            title="Localize"
            description="Anote o nome, endereço, bairro e um telefone de contato visível."
          />
          <Step
            icon={<Camera className="h-5 w-5" />}
            number="02"
            title="Registre"
            description="Use uma foto própria da equipe e informe o link público da imagem na ficha."
          />
          <Step
            icon={<ClipboardList className="h-5 w-5" />}
            number="03"
            title="Revise"
            description="Confira categoria, contato e localização antes de salvar a ficha."
          />
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <h3 className="font-display font-semibold">Acompanhar os cadastros</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Revise as fichas, complete dados e acompanhe o status de publicação no painel de
            empresas.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/admin/empresas">Abrir empresas cadastradas</Link>
          </Button>
        </div>
      </div>
    </AdminShell>
  );
}

function Step({
  icon,
  number,
  title,
  description,
}: {
  icon: React.ReactNode;
  number: string;
  title: string;
  description: string;
}) {
  return (
    <article className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between text-brand">
        {icon}
        <span className="text-xs font-semibold">{number}</span>
      </div>
      <h3 className="mt-4 font-display font-semibold">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
    </article>
  );
}
