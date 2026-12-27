type CityRow = {
  name: string;
  n_high: number;
  n_new_high: number;
  sum_kwp_high: number;
  high_per_km2: number;
};

function validRow(row: CityRow): boolean {
  return typeof row?.name === "string"
    && Number.isInteger(row.n_high) && row.n_high >= 0
    && Number.isInteger(row.n_new_high) && row.n_new_high >= 0 && row.n_new_high <= row.n_high
    && Number.isFinite(row.sum_kwp_high) && row.sum_kwp_high >= 0
    && Number.isFinite(row.high_per_km2) && row.high_per_km2 >= 0;
}

export function citySurvey(counts: { rows?: CityRow[] } | null, name: string | null) {
  const rows = counts?.rows;
  if (!Array.isArray(rows) || !rows.every(validRow)) {
    return { available: false, row: null, summary: "Unavailable", message: "We could not load the city survey results." };
  }
  if (!name) {
    return { available: false, row: null, summary: "No match", message: "We could not match this location to a city in the survey." };
  }
  const match = rows.find(row => row.name === name);
  if (!match) {
    return { available: true, row: null, summary: "No entry", message: "The survey has no entry for this city." };
  }
  const ranked = rows.filter(row => row.high_per_km2 > 0).sort((a, b) => b.high_per_km2 - a.high_per_km2);
  return {
    available: true,
    row: { ...match, densityRank: ranked.indexOf(match) + 1, densityTotal: ranked.length },
    summary: match.n_high === 0 ? "0 high-confidence" : `${match.n_high} detected`,
    message: match.n_high === 0 ? "The survey recorded 0 high-confidence detections. Rooftop solar may still be present." : "",
  };
}
