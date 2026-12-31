export type Load = {
  bill: number;
  usage: number | null;
  daytime: number;
  rate: number;
  credit: number;
  performance: number;
};
type Quote = { size: number; price: number };
const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function roofLimit(area: number) {
  return Math.round(area * 0.8 * 0.15 * 10) / 10;
}

function check(n: number, low: number, high: number) {
  if (!Number.isFinite(n) || n < low || n > high) throw new RangeError("Check the entered values.");
}

// GHI divided by 1 kW/m² reference irradiance gives equivalent full-sun hours.
function production(daily: number[], size: number, performance: number) {
  check(size, 0.1, 100);
  check(performance, 1, 100);
  if (daily.length !== 12) throw new RangeError("Missing sunlight data.");
  return days.map((d, i) => {
    check(daily[i], 0.01, 12);
    return d * daily[i] * size * performance / 100;
  });
}

export function annualProduction(daily: number[], size: number, performance: number) {
  return production(daily, size, performance).reduce((sum, value) => sum + value, 0);
}

export function evaluateQuote(load: Load, quote: Quote, daily: number[]) {
  const { bill, usage, rate, daytime, credit, performance } = load;
  check(bill, 1, 1000000);
  check(rate, 0.01, 100);
  check(daytime, 0, 100);
  check(credit, 0, 100);
  if (usage !== null) check(usage, 0, 100000);
  check(quote.price, 1, 100000000);
  const monthlyLoad = usage ?? bill / rate;
  const months = production(daily, quote.size, performance).map(generated => {
    const used = Math.min(generated, monthlyLoad * daytime / 100);
    const surplus = generated - used;
    const avoided = Math.min(bill, used * rate);
    // Only credit that could offset this month's remaining bill counts here.
    const credited = Math.min(bill - avoided, surplus * credit);
    return { generated, used, surplus, avoided, credited, value: avoided + credited };
  });
  const sum = (key: keyof typeof months[number]) =>
    months.reduce((total, month) => total + month[key], 0);
  const value = sum("value");
  return {
    ...quote, months, value, monthlyLoad, generated: sum("generated"), used: sum("used"),
    surplus: sum("surplus"), credited: sum("credited"), avoided: sum("avoided"),
    years: value > 0 ? quote.price / value : null,
  };
}
