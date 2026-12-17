import { useEffect, useState } from "react";

const ARENA_BASE_URL = "https://api.are.na/v2";

type ArenaImageSource = {
  url?: string | null;
};

type ArenaBlock = {
  id: number | string;
  class?: string;
  title?: string | null;
  image?: {
    display?: ArenaImageSource | null;
    large?: ArenaImageSource | null;
    original?: ArenaImageSource | null;
    square?: ArenaImageSource | null;
    thumb?: ArenaImageSource | null;
  } | null;
};

type ArenaChannelResponse = {
  contents?: ArenaBlock[];
};

export type ArenaImage = {
  id: string;
  title: string;
  url: string;
};

function getArenaImage(block: ArenaBlock): ArenaImage | null {
  // Prefer square for the small marquee tiles
  const url =
    block.image?.square?.url ??
    block.image?.display?.url ??
    block.image?.thumb?.url ??
    block.image?.large?.url ??
    block.image?.original?.url;

  if (!url) return null;

  return {
    id: String(block.id),
    title: block.title ?? "Are.na image",
    url,
  };
}

export function useArenaChannel(
  slug: string,
  { per = 48 }: { per?: number } = {},
) {
  const [images, setImages] = useState<ArenaImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const url = new URL(`${ARENA_BASE_URL}/channels/${slug}`);
        url.searchParams.set("per", String(per));

        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`Are.na ${response.status}`);
        }

        const data = (await response.json()) as ArenaChannelResponse;
        const next =
          data.contents
            ?.map(getArenaImage)
            .filter((image): image is ArenaImage => image !== null) ?? [];

        if (!ignore) setImages(next);
      } catch (err) {
        if (!ignore) {
          setImages([]);
          setError(err instanceof Error ? err.message : "Failed to load");
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    void load();
    return () => {
      ignore = true;
    };
  }, [slug, per]);

  return { images, loading, error };
}
