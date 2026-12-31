import { readFileSync } from "node:fs";
import { join } from "node:path";
import { surveyRegions } from "./region-definitions";

type Calibration = "ncr_holdout" | "regional_holdout" | "no_local_calibration";

export function summarizeRegion(data: unknown, slug: string) {
  const collection = data as {
    type?: unknown;
    features?: { properties?: { tier?: unknown } }[];
    _meta?: {
      region?: unknown;
      generated_utc?: unknown;
      total_tiles_scanned?: unknown;
      scan_status?: unknown;
      calibrated?: unknown;
      v4_calibrated_holdout_at_t085?: unknown;
    };
  } | null;
  if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) return null;
  const meta = collection._meta;
  if (slug !== "ncr" && meta?.region !== slug) return null;
  const tilesScanned = meta?.total_tiles_scanned;
  const generatedUtc = meta?.generated_utc;
  if (typeof tilesScanned !== "number" || !Number.isSafeInteger(tilesScanned) ||
      tilesScanned < collection.features.length || typeof generatedUtc !== "string" ||
      !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T.*Z$/.test(generatedUtc) || !Number.isFinite(Date.parse(generatedUtc))) return null;

  const calibration: Calibration = slug === "ncr" && meta?.v4_calibrated_holdout_at_t085
    ? "ncr_holdout"
    : meta?.calibrated === true ? "regional_holdout" : "no_local_calibration";
  let high = 0;
  let candidate = 0;
  let excluded = 0;
  for (const feature of collection.features) {
    switch (feature?.properties?.tier) {
      case "high": high++; break;
      case "candidate": candidate++; break;
      case "low_confidence": excluded++; break;
      default: return null;
    }
  }
  return { partial: meta?.scan_status === "partial", tilesScanned, generatedUtc, calibration, high, candidate, excluded };
}

export function readRegionalEvidence() {
  return surveyRegions.map((region) => {
    const filename = `rooftop_solar_${region.slug}.geojson`;
    let evidence: ReturnType<typeof summarizeRegion> = null;
    try {
      evidence = summarizeRegion(JSON.parse(readFileSync(join("public", "data", filename), "utf8")), region.slug);
    } catch {
      // A missing file or invalid JSON leaves this row explicitly unavailable.
    }
    return { ...region, filename, evidence };
  });
}

export const calibrationLabels: Record<Calibration, string> = {
  ncr_holdout: "NCR holdout",
  regional_holdout: "Local holdout",
  no_local_calibration: "No local calibration",
};

export function regionalEvidenceCsv(rows: ReturnType<typeof readRegionalEvidence>): string {
  const headings = [
    "region", "region_name", "franchise", "source_geojson", "status", "generated_utc",
    "tiles_scanned", "calibration", "high_tier_tiles", "candidate_tiles", "below_candidate_tier_tiles",
  ];
  const lines = rows.map(({ slug, name, franchise, filename, evidence }) => [
    slug, name, franchise, `/data/${filename}`, evidence ? (evidence.partial ? "partial" : "published") : "unavailable",
    evidence?.generatedUtc, evidence?.tilesScanned, evidence?.calibration,
    evidence?.high, evidence?.candidate, evidence?.excluded,
  ]);
  function csvCell(value: string | number | undefined) {
    if (value === undefined) return "";
    return typeof value === "number" ? String(value) : `"${value.replaceAll('"', '""')}"`;
  }
  return [headings.join(","), ...lines.map(line => line.map(csvCell).join(","))].join("\r\n") + "\r\n";
}
