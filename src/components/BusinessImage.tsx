import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { isRealBusinessPhoto } from "@/lib/business-images";

const categoryVisuals = [
  { match: "aliment", emoji: "🍽️", color: "from-orange-100 via-amber-50 to-rose-100" },
  { match: "loja", emoji: "🛍️", color: "from-amber-100 via-yellow-50 to-lime-100" },
  { match: "beleza", emoji: "✂️", color: "from-pink-100 via-rose-50 to-fuchsia-100" },
  { match: "servi", emoji: "🔧", color: "from-sky-100 via-blue-50 to-indigo-100" },
  { match: "saúde", emoji: "❤️", color: "from-emerald-100 via-teal-50 to-cyan-100" },
];

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("pt-BR"))
    .join("");
}

export function BusinessImage({
  src,
  name,
  category,
  className,
  size = "card",
}: {
  src: string | null | undefined;
  name: string;
  category: string;
  className?: string;
  size?: "card" | "hero";
}) {
  const [failed, setFailed] = useState(false);
  const hasPhoto = isRealBusinessPhoto(src) && !failed;
  const visual = categoryVisuals.find((item) =>
    category.toLocaleLowerCase("pt-BR").includes(item.match),
  ) ?? {
    emoji: "📍",
    color: "from-slate-100 via-sky-50 to-blue-100",
  };

  useEffect(() => setFailed(false), [src]);

  if (hasPhoto) {
    return (
      <img
        src={src}
        alt={name}
        loading={size === "hero" ? "eager" : "lazy"}
        decoding="async"
        onError={() => setFailed(true)}
        className={cn("object-cover", className)}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`Foto ainda não cadastrada para ${name}`}
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br",
        visual.color,
        className,
      )}
    >
      <span aria-hidden="true" className={size === "hero" ? "text-6xl" : "text-3xl"}>
        {visual.emoji}
      </span>
      <span className="absolute bottom-1.5 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 shadow-sm">
        {getInitials(name)}
      </span>
    </div>
  );
}
