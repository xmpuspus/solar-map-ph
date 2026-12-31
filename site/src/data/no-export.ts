const selfUsePercentages = [25, 50, 75, 100];

/** Theoretical annual retail value of self-consumption, in pesos. */
export function annualCeiling(generationKwh: number, retailRate: number, monthlyBill: number): number | null {
  return annualSelfUseValue(generationKwh, retailRate, monthlyBill, 1);
}

/** Share is the fraction of potential generation used on site at the time of production. */
export function annualSelfUseValue(generationKwh: number, retailRate: number, monthlyBill: number, share: number, annualUse = Infinity): number | null {
  if (!Number.isFinite(share) || share < 0 || share > 1) return null;
  if (![generationKwh, retailRate, monthlyBill].every(n => Number.isFinite(n) && n > 0)) return null;
  if (!(annualUse >= 0)) return null;
  const ceiling = Math.min(Math.min(generationKwh * share, annualUse) * retailRate, monthlyBill * 12);
  return Number.isFinite(ceiling) ? ceiling : null;
}

export function noExportSummary(generationKwh: number, retailRate: number, monthlyBill: number, monthlyInput = ""): string {
  const annualUse = monthlyInput.trim() ? Number(monthlyInput) * 12 : Infinity;
  if (monthlyInput.trim() && !(annualUse >= 0 && annualUse <= Number.MAX_SAFE_INTEGER)) return "Check your billed energy.";
  const ceiling = annualSelfUseValue(generationKwh, retailRate, monthlyBill, 1, annualUse);
  if (ceiling === null) return "A no-export bill estimate requires a valid local tariff, generation estimate and average monthly bill.";
  const pesos = (value: number) => Math.floor(value).toLocaleString("en-PH");
  const rows = selfUsePercentages.map(percent => {
    const value = annualSelfUseValue(generationKwh, retailRate, monthlyBill, percent / 100, annualUse);
    if (value === null) return "";
    return `<span role="listitem" data-self-use><strong>${percent}%</strong> ₱${pesos(value)}${value === monthlyBill * 12 ? " (bill cap)" : ""}</span>`;
  }).join("");
  return `<strong>Illustrative annual no-export scenario: ₱${pesos(ceiling)}.</strong>
    This assumes up to 100% of potential generation is used on site as it is generated, limited by your annual bill and any billed kWh you enter.
    <span class="block mt-3 text-sm font-semibold">What if you use less of that power as it’s generated?</span>
    <span class="block text-sm">Share used on site · illustrative value per year</span>
    <span role="list" class="grid grid-cols-2 sm:grid-cols-4 gap-2 my-2 text-sm">${rows}</span>
    We value each share using Meralco’s benchmark for a typical home using 200 kWh per month and limit the amount to 12 times the monthly bill you entered. These are estimates.
    Fixed charges remain payable.
    Actual savings depend on seasonal generation, daytime use and the charges on your bill. Payback and 25-year returns require a consumption profile and project costs.
    Export income is excluded. Under <a class="text-accent-steel" href="https://www.meralco.com.ph/residential/energy-solutions/solar-and-renewables/solar-net-metering">Meralco net metering</a>,
    approved participants receive the applicable blended generation cost for eligible exports.`;
}

export function energySummary(generationKwh: number, monthlyInput: string): string {
  if (!monthlyInput.trim()) return "";
  const annual = Number(monthlyInput) * 12;
  if (!Number.isFinite(annual) || annual < 0 || annual > Number.MAX_SAFE_INTEGER) {
    return "<p>Enter a valid average monthly consumption in kWh, or leave it blank.</p>";
  }
  if (!Number.isFinite(generationKwh) || generationKwh <= 0) return "";
  const kwh = (value: number) => Math.floor(value).toLocaleString("en-PH") + " kWh";
  const rows = selfUsePercentages.map(percent => {
    const limit = Math.min(annual, generationKwh * (percent / 100));
    return `<span role="listitem"><strong>${percent}%</strong> ${kwh(limit)}</span>`;
  }).join("");
  return `<div data-energy class="mt-4 border-t border-ink-300/40 pt-3 text-sm">
    <p><strong>Annualized billed use: ${kwh(annual)}/year</strong> (monthly average × 12).</p>
    <p>Maximum solar energy used on site per year at each share of potential generation, limited by billed use:</p>
    <div role="list" class="grid grid-cols-2 sm:grid-cols-4 gap-2 my-2">${rows}</div>
    <p>These are theoretical limits. Your home must use the power at the same time the panels generate it.
    These limits also cap the energy valued in pesos above.</p>
  </div>`;
}
