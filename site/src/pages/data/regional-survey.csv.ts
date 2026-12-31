import { readRegionalEvidence, regionalEvidenceCsv } from "../../data/region-evidence";

export function GET() {
  return new Response(regionalEvidenceCsv(readRegionalEvidence()), {
    headers: { "Content-Type": "text/csv; charset=utf-8" },
  });
}
