import { evaluateQuote, roofLimit } from "./planning";

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const select = (id: string) => el(id) as HTMLSelectElement;
const form = el("compare-form") as HTMLFormElement;
const utility = select("utility");
let previousUtility = utility.value;
const sun = select("sun");
const number = (value: number) => Math.round(value).toLocaleString("en-PH");
const pesos = (value: number) => "₱" + number(value);
const energy = (value: number) => number(value) + " kWh";
type Result = ReturnType<typeof evaluateQuote>;
const years = (n: number | null) => n === null ? "No offset" : n > 100 ? ">100 yr" : n < 0.1 ? "<0.1 yr" : n.toFixed(1) + " yr";
const value = (id: string) => input(id).valueAsNumber;
const optional = (id: string) => input(id).value === "" ? null : value(id);
const results = el("comparison");
const buttons = [el("csv"), el("print")] as HTMLButtonElement[];
let csv = "";
const advanced = el("advanced") as HTMLDetailsElement;
advanced.open = matchMedia("(min-width:1024px)").matches;
let wasOpen = false;
window.addEventListener("beforeprint", () => { wasOpen = advanced.open; advanced.open = true; });
window.addEventListener("afterprint", () => { advanced.open = wasOpen; });
const fields = Array.from(form.querySelectorAll<HTMLInputElement>("input[type=number]"));
for (const field of fields) {
  const error = document.createElement("span");
  error.className = "quote-error";
  error.id = field.id + "-error";
  error.hidden = true;
  const label = field.closest("label")!;
  field.dataset.name = label.textContent!.trim();
  // Keep the feedback in the same grid cell as its control.
  field.after(error);
  field.setAttribute("aria-describedby", error.id);
}

function showQuote(result: Result, i: number, peak: number) {
  const row: Record<string,string> = {
    pricePer: pesos(result.price / result.size),
    generated: energy(result.generated), used: energy(result.used), surplus: energy(result.surplus),
    avoided: pesos(result.avoided), credited: pesos(result.credited), value: pesos(result.value),
    years: years(result.years),
  };
  for (const [key, text] of Object.entries(row)) {
    document.querySelectorAll(`[data-metric="${key}"] td`)[i].textContent = text;
  }
  const table = el(i ? "monthsB" : "monthsA") as HTMLTableElement;
  result.months.forEach((m, j) => {
    const bar = document.querySelectorAll<HTMLElement>(".chart i")[2 * j + i];
    bar.style.height = (100 * m.generated / peak) + "%";
    bar.title = energy(m.generated);
    [m.generated, m.used, m.surplus, m.value].forEach((n, k) => {
      table.tBodies[0].rows[j].cells[k + 1].textContent = number(n);
    });
  });
}

function calculate() {
  csv = "";
  results.hidden = true;
  buttons.forEach(btn => btn.disabled = true);
  const exportsOn = input("export").checked;
  const credit = input("credit");
  if (utility.value !== previousUtility) {
    previousUtility = utility.value;
    // A hidden export rate still belongs to the previous utility.
    if (credit.value || credit.validity.badInput) {
      credit.value = "";
      el("credit-reset").textContent = "Export rate cleared after switching rate sources. Confirm the rate with your utility.";
      if (exportsOn) advanced.open = true;
    }
  }
  credit.disabled = !exportsOn;
  el("credit-field").hidden = !exportsOn;
  el("export-note").textContent = exportsOn
    ? "Uses your credit rate for surplus up to each month’s remaining bill. Excludes carryover and cash payments."
    : "Zero export value. Only use a credit rate confirmed by your utility.";
  el("day-label").textContent = value("daytime") + "%";
  el("usage-note").textContent = "";
  el("rate-date").textContent = utility.value === "manual"
    ? "Custom rate. Use the cost of electricity you would avoid buying."
    : utility.selectedOptions[0].textContent + ". Check this example against your bill.";
  const reference = sun.selectedOptions[0];
  (el("climate-link") as HTMLAnchorElement).href = reference.dataset.url!;
  el("assumptions").textContent = [reference.textContent, exportsOn ? "Export credits on" : "No export credits", input("performance").value + "% performance"].join(" · ");
  for (const field of fields) {
    const error = el(field.id + "-error");
    const invalid = !field.validity.valid;
    field.setAttribute("aria-invalid", String(invalid));
    error.hidden = !invalid;
    error.textContent = invalid ? field.validationMessage : "";
  }
  const invalid = fields.find(field => !field.validity.valid);
  const quote = invalid?.closest("fieldset")?.querySelector("legend")?.textContent;
  el("problem").textContent = invalid
    ? "Check " + (quote ? quote + " " : "") + invalid.dataset.name + ". " + invalid.validationMessage : "";
  if (invalid) return;

  const load = {
    bill: value("bill"), usage: optional("kwh"), rate: value("rate"), daytime: value("daytime"),
    performance: value("performance"), credit: exportsOn ? value("credit") : 0,
  };
  const daily = JSON.parse(reference.dataset.daily!);
  const quotes = ["A", "B"].map(letter => evaluateQuote(load, {
    size: value("size" + letter), price: value("price" + letter),
  }, daily));
  const [a,b] = quotes;
  el("usage-note").textContent = load.usage === null
    ? `Estimated ${energy(a.monthlyLoad)}/month from bill ÷ rate. Enter billed kWh for a closer estimate.`
    : `Using ${energy(a.monthlyLoad)}/month from your bill. Both estimates assume the same demand each month.`;
  const maximum = Math.max(...quotes.flatMap(q => q.months.map(m => m.generated)));
  const tick = 10 ** Math.floor(Math.log10(maximum / 2));
  const peak = 2 * tick * Math.ceil(maximum / (2 * tick));
  el("tick-max").textContent = peak.toLocaleString("en-PH");
  el("tick-mid").textContent = (peak / 2).toLocaleString("en-PH");
  quotes.forEach((q, i) => showQuote(q, i, peak));
  const delta = b.value - a.value;
  const costDelta = b.price - a.price;
  el("difference").textContent = Math.abs(delta) < 0.5
    ? `Both quotes reduce the first-year bill by about ${pesos(a.value)}.`
    : `Quote ${delta > 0 ? "B" : "A"} offsets ${pesos(Math.abs(delta))} more in year one.`;
  const more = costDelta > 0 ? "B" : "A";
  const extra = costDelta === 0 ? "Both cost the same up front." : `Quote ${more} costs ${pesos(Math.abs(costDelta))} more up front.`;
  const payback = delta * costDelta > 0 && Math.abs(delta) >= 0.5
    ? ` At that rate, the extra cost takes ${years(costDelta / delta)} to recover.` : "";
  el("detail").textContent = extra + payback;
  const withoutCredits = el("without-credits");
  withoutCredits.hidden = !exportsOn;
  if (exportsOn) {
    // Compare unrounded avoided purchases, even when both display the same pesos.
    const dependsOnCredits = payback && Math.abs(costDelta) >= 0.5 &&
      (costDelta > 0 ? b.avoided <= a.avoided : a.avoided <= b.avoided);
    withoutCredits.textContent =
      `Without export credits, estimated year-one bill reductions from household use are A ${pesos(a.avoided)} and B ${pesos(b.avoided)}.` +
      (dependsOnCredits ? " Recovering the extra cost depends on export credits under these assumptions." : "");
  }
  const area = optional("area");
  const limit = area === null ? null : roofLimit(area);
  const over = quotes.flatMap((q,i) => limit !== null && q.size > limit ? [i ? "B" : "A"] : []);
  el("fit").textContent = limit === null ? "Roof fit unchecked. Add an area to estimate available space."
    : `Estimated space for ${limit.toFixed(1)} kWp at 80% usable area and 0.15 kWp/m². ` +
      (over.length ? `Check the layout for ${over.join(" and ")} before relying on these estimates.` : "Verify clearances on site.");
  const profile = a.months.map(m => m.generated);
  const monthLabel = (n: number) => document.querySelectorAll(".chart span")[profile.indexOf(n)].textContent;
  const low = Math.min(...profile), high = Math.max(...profile);
  const pair = (n:number) => {
    const other = b.months[profile.indexOf(n)].generated;
    return `${monthLabel(n)} (${energy(n)} for A, ${energy(other)} for B)`;
  };
  el("season").textContent = `Output peaks in ${pair(high)} and is lowest in ${pair(low)}.`;
  el("chart-source").textContent = `NASA POWER · ${reference.textContent} · ${sun.dataset.period} · ${load.performance}% performance`;
  const headings = ["quote","month","size_kwp","price_php","monthly_bill_php","monthly_load_kwh","load_source","rate_php_kwh","rate_reference","daytime_pct","export_php_kwh","performance_pct","roof_m2","sunlight_reference","daily_ghi_kwh_m2","generation_kwh","used_kwh","surplus_kwh","avoided_php","credit_applied_php","bill_reduction_php"];
  const rows = quotes.flatMap((q, i) => q.months.map((m, j) => [
    i ? "B" : "A", j + 1, q.size, q.price, load.bill, a.monthlyLoad, load.usage === null ? "bill/rate" : "entered",
    load.rate, utility.selectedOptions[0].textContent, load.daytime, load.credit, load.performance, area ?? "",
    reference.textContent, daily[j], m.generated, m.used, m.surplus, m.avoided, m.credited, m.value,
  ]));
  csv = [headings,...rows].map(row => row.map(cell => typeof cell === "number" ? Number(cell.toFixed(6)) : '"' + String(cell).replaceAll('"', '""') + '"').join(",")).join("\r\n");
  results.hidden = false;
  buttons.forEach(btn => btn.disabled = false);
}

function refresh() {
  try { calculate(); }
  catch { el("problem").textContent = "The selected reference or inputs could not be used. Check the values or choose a different reference."; }
}

form.addEventListener("submit", e => e.preventDefault());
form.addEventListener("input", e => {
  if (e.target === utility) {
    input("rate").value = utility.selectedOptions[0].dataset.rate ?? "";
  } else if (e.target === input("rate")) {
    utility.value = "manual";
  } else if (e.target === input("credit")) {
    el("credit-reset").textContent = "";
  }
  refresh();
});
el("reset").addEventListener("click", () => {
  form.reset();
  el("credit-reset").textContent = "";
  refresh();
});
el("print").addEventListener("click", () => window.print());
el("csv").addEventListener("click", () => {
  if (!csv) return;
  const url = URL.createObjectURL(new Blob(["\ufeff",csv], {type:"text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "solar-quotes.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// Only numeric inputs pass between tools. Clear the fragment before printing or copying the URL.
const params = new URLSearchParams(location.hash.slice(1));
if (["bill", "kwh", "area"].some(key => params.has(key))) {
  for (const id of ["bill", "kwh", "area"]) {
    const raw = params.get(id);
    if (raw && /^\d+(\.\d+)?$/.test(raw)) input(id).value = raw;
  }
  history.replaceState(null, "", location.pathname);
}
refresh();
