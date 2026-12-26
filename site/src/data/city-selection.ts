type CityFeature = {
  properties: { name: string; psgc_code: string; province?: string };
  geometry: unknown;
};

type Boundaries = { type: "FeatureCollection"; features: CityFeature[] };

export function validBoundaries(data: unknown): data is Boundaries {
  const fc = data as Partial<Boundaries> | null;
  return fc?.type === "FeatureCollection" && Array.isArray(fc.features) &&
    fc.features.length > 0 && fc.features.every(f =>
      typeof f?.properties?.name === "string" && f.properties.name.trim() &&
      typeof f.properties.psgc_code === "string" && f.properties.psgc_code.trim()
    );
}

function normalizeCity(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[-\s]+/g, " ").trim();
}

export function selectCity(data: unknown, query: string): CityFeature | "unavailable" | "unknown" | "ambiguous" {
  if (!validBoundaries(data)) return "unavailable";
  const norm = normalizeCity(query);
  if (!norm) return "unknown";
  const matches = data.features.filter(f => normalizeCity(f.properties.name).includes(norm));
  const exact = matches.filter(f => normalizeCity(f.properties.name) === norm);
  const candidates = exact.length ? exact : matches;
  if (!candidates.length) return "unknown";
  return candidates.length === 1 ? candidates[0] : "ambiguous";
}
