/** Theoretical annual retail value of self-consumption, in pesos. */
export function annualCeiling(generationKwh: number, retailRate: number, monthlyBill: number): number | null {
  if (![generationKwh, retailRate, monthlyBill].every(n => Number.isFinite(n) && n > 0)) return null;
  const ceiling = Math.min(generationKwh * retailRate, monthlyBill * 12);
  return Number.isFinite(ceiling) ? ceiling : null;
}

export function noExportSummary(generationKwh: number, retailRate: number, monthlyBill: number): string {
  const ceiling = annualCeiling(generationKwh, retailRate, monthlyBill);
  if (ceiling === null) return "A no-export bill estimate requires a valid local tariff, generation estimate and average monthly bill.";
  const pesos = Math.floor(ceiling).toLocaleString("en-PH");
  return `<strong>No-export annual bill reduction ceiling: ₱${pesos}.</strong>
    This theoretical limit is the lower of annual generation valued at the benchmark retail rate and 12 times your average monthly bill.
    Fixed charges remain payable. Only power used on site as it is generated can displace purchases.
    Seasonal changes and daytime demand can make actual savings much lower. Payback and 25-year returns require a consumption profile and project costs.
    Export income is excluded. Under <a class="text-accent-steel" href="https://www.meralco.com.ph/residential/energy-solutions/solar-and-renewables/solar-net-metering">Meralco net metering</a>,
    approved participants receive the applicable blended generation cost for eligible exports.`;
}
