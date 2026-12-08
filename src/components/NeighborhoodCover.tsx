import { useEffect, useState } from "react";
import type { DBBusiness } from "@/hooks/useBusinesses";
import type { DBNeighborhood } from "@/hooks/useNeighborhoods";
import { matchesNeighborhood } from "@/lib/neighborhoods";
import { isRealBusinessPhoto } from "@/lib/business-images";
import burger from "@/assets/burger.jpg";
import loja from "@/assets/loja.jpg";
import padaria from "@/assets/padaria.jpg";
import academia from "@/assets/academia.jpg";

const illustrativeCovers: Record<string, string> = {
  "06-de-agosto": burger,
  bec: loja,
  base: padaria,
  bosque: academia,
};
const coverRotation = [burger, loja, padaria, academia];

function fallbackCover(slug: string) {
  if (illustrativeCovers[slug]) return illustrativeCovers[slug];
  const index = [...slug].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return coverRotation[index % coverRotation.length];
}

export function NeighborhoodCover({
  neighborhood,
  businesses,
}: {
  neighborhood: DBNeighborhood;
  businesses: DBBusiness[];
}) {
  const [failed, setFailed] = useState(false);
  const localBusinessPhoto = businesses.find(
    (business) =>
      matchesNeighborhood(business, neighborhood) && isRealBusinessPhoto(business.image_url),
  )?.image_url;
  useEffect(() => setFailed(false), [localBusinessPhoto]);
  const usesIllustration = !localBusinessPhoto || failed;
  const image = usesIllustration ? fallbackCover(neighborhood.slug) : localBusinessPhoto;

  return (
    <>
      <img
        src={image}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {usesIllustration && (
        <span className="absolute right-2 top-2 z-10 rounded-full bg-black/45 px-2 py-1 text-[9px] font-medium text-white backdrop-blur-sm">
          Imagem ilustrativa
        </span>
      )}
    </>
  );
}
