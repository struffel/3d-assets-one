import { AssetType } from "../asset/asset-type.ts";
import type { Candidate } from "./shared.ts";

// The legacy catalog is a curated list, not an API. These are its text-fragment
// names grouped by the original page; HTTPS pages and previews are available.
const catalog: Record<string, string> = {
  Day: `06-07_Day_H 06-07_Day_G 06-07_Day_F 06-07_Day_E 06-07_Day_D 06-07_Day_C 06-07_Day_B 06-07_Day_A
    05-28_Day_D 05-28_Day_C 05-28_Day_B 05-28_Day_A 05-18_Day_G 05-18_Day_F 05-18_Day_E 05-18_Day_D 05-18_Day_C 05-18_Day_B 05-18_Day_A
    05-16_Day_F 05-16_Day_E 05-16_Day_D 05-16_Day_C 05-16_Day_B 05-16_Day_A 05-08_Day_B 05-08_Day_A
    04-23_Day_D 04-23_Day_C 04-23_Day_B 04-23_Day_A 04-18_Cloudy 04-17_Cloudy 04-16_Sky`,
  Evening: `03-28_Sunset 03-29_Sunset 04-03_Sun_A 04-03_Sun_B 04-06_Sun_A 04-06_Sun_B 04-06_Sun_C
    04-11_Sun_A 04-11_Sun_B 04-11_Sun_C 04-11_Sun_D 04-12_Sun_A 04-12_Sun_A 04-12_Sun_C
    04-16_Sun_A 04-16_Sun_B 04-16_Sun_C 04-16_Sun_D 04-16_Sun_E 04-18_Sun_A 04-18_Sun_B 04-18_Sun_C
    04-23_Sun_A 04-23_Sun_B 04-23_Sun_C 04-23_Sun_D 04-26_Sun_A 04-26_Sun_B 04-29_Sun_A 04-29_Sun_B 04-29_Sun_C
    05-01_Sun_A 05-01_Sun_B 05-01_Sun_C 05-01_Sun_D 05-01_Sun_E 05-01_Sun_G 05-11_Sun_A 05-11_Sun_B 05-11_Sun_C 05-11_Sun_D
    05-23_Sunset_A 05-23_Sunset_B 05-23_Sunset_C 05-23_Sunset_D 05-29_Sunset_A 05-29_Sunset_B 05-29_Sunset_C 05-29_Sunset_D
    06-02_Sunset_A 06-02_Sunset_B 06-02_Sunset_C 06-02_Sunset_D 06-03_Sunset_A 06-03_Sunset_B 06-03_Sunset_C
    06-09_Sunset_A 06-09_Sunset_B 06-09_Sunset_C 06-14_Sunset_A 06-14_Sunset_B 06-14_Sunset_C
    07-25_Sunset_A 07-25_Sunset_B 07-25_Sunset_C 07-25_Sunset_D 08-08_Sunset_A 08-08_Sunset_B 08-08_Sunset_C 08-08_Sunset_D 08-08_Sunset_E`,
  Night: `02-04_Garage 03-19_Night_A 03-19_Night_B 03-30_Night 04-06_Fila_Night_A 04-06_Fila_Night_B
    04-07_Brum_Night_A 04-07_Fila_lnter 04-19_Night_A 04-19_Night_B 04-19_Night_C 04-21_Night_A 04-21_Night_B 04-21_Night_C
    04-28_Night_A 04-28_Night_B 04-28_Night_C 04-28_Night_D 04-28_Night_E 04-29_Night_A 04-29_Night_B
    05-05_Night_A 05-05_Night_B 08-07_Night_A 08-07_Night_B`,
  Other: `05-20_Park_A 05-20_Park_B 05-20_Park_C 05-20_Park_D 05-20_Park_E 05-20_Park_F
    08-21_Swiss_A 08-21_Swiss_B 08-21_Swiss_C 08-21_Swiss_D 08-21_Swiss_E
    10-30_Forest_A 10-30_Forest_B 10-30_Forest_C 10-30_Forest_D 10-30_Forest_E 10-30_Forest_F
    11-13_Forest_A 11-13_Forest_B 11-13_Forest_C 11-13_Forest_D`,
};

export async function* noEmotionHdrs(): AsyncGenerator<Candidate> {
  const seen = new Set<string>();
  for (const [category, names] of Object.entries(catalog)) {
    for (const title of names.trim().split(/\s+/)) {
      const fragment = encodeURIComponent(title).replace(/-/g, "%2D").replace(/_/g, "%5F");
      const url = `https://noemotionhdrs.net/hdr${category.toLowerCase()}.html#:~:text=${fragment}`;
      if (seen.has(url)) continue;
      seen.add(url);
      yield { key: url, url, title, tags: ["Sky", category], type: AssetType.Hdri,
        image: `https://noemotionhdrs.net/Previews/772x386/${category}/${encodeURIComponent(title)}.jpg` };
    }
  }
}