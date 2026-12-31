import regionsCfg from "./regions.json";

export type SurveyRegion = {
  slug: string;
  name: string;
  franchise: string;
  // West, south, east, north.
  bbox: [number, number, number, number];
};

export const surveyRegions: SurveyRegion[] = [
  { slug: "ncr", name: "Greater Metro Manila", franchise: "Meralco", bbox: [120.88, 14.20, 121.22, 14.85] },
  ...regionsCfg.regions.map((r): SurveyRegion => {
    const [south, west, north, east] = r.bbox;
    return { slug: r.slug, name: r.display_name, franchise: r.franchise, bbox: [west, south, east, north] };
  }),
];
