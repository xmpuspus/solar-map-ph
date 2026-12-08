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
  return `<strong>Illustrative annual no-export scenario: ₱${pesos}.</strong>
    We value potential generation using Meralco’s benchmark for a typical home using 200 kWh per month and limit the amount to 12 times the monthly bill you entered. It is neither an upper bound nor a forecast of actual savings.
    Fixed charges remain payable. Only power used on site as it is generated can displace purchases.
    Actual savings depend on seasonal generation, daytime use and the charges on your bill. Payback and 25-year returns require a consumption profile and project costs.
    Export income is excluded. Under <a class="text-accent-steel" href="https://www.meralco.com.ph/residential/energy-solutions/solar-and-renewables/solar-net-metering">Meralco net metering</a>,
    approved participants receive the applicable blended generation cost for eligible exports.`;
}
