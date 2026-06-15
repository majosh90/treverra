#!/usr/bin/env node
/**
 * Regenerate the world-cities reference dataset for the wishlist autocomplete.
 *
 * Usage:
 *   npm i -D all-the-cities countries-list
 *   node tooling-docs/generate-cities.cjs
 *
 * Outputs:
 *   tooling-docs/cities_import.csv     -> import into the Supabase `cities` table
 *   src/lib/accounts/countries.ts      -> COUNTRIES[] used for country suggestions
 *
 * Source: `all-the-cities` (GeoNames-derived, population-tagged). Cutoff: population >= 15000
 * (~24k cities; includes satellites like Évora/Setúbal). Raise/lower MIN_POP to taste.
 */
const fs = require("fs");
const path = require("path");
const cities = require("all-the-cities");
const { countries } = require("countries-list");

const MIN_POP = 15000;
const csvField = (v) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const rows = [];
const countrySet = new Set();
for (const c of cities) {
  if (c.population < MIN_POP) continue;
  const cname = countries[c.country] && countries[c.country].name;
  if (!cname) continue;
  const [lon, lat] = (c.loc && c.loc.coordinates) || ["", ""];
  rows.push([csvField(c.name), csvField(cname), c.country, c.population, lat, lon].join(","));
  countrySet.add(cname);
}

const csvPath = path.join(__dirname, "cities_import.csv");
fs.writeFileSync(csvPath, "name,country,country_code,population,lat,lon\n" + rows.join("\n") + "\n");
console.log(`Wrote ${rows.length} cities -> ${csvPath}`);

const list = [...countrySet].sort((a, b) => a.localeCompare(b));
const ts =
  "// Country names (derived from the world-cities dataset). Used for wishlist country suggestions.\n" +
  "export const COUNTRIES: string[] = [\n" +
  list.map((n) => "  " + JSON.stringify(n) + ",").join("\n") +
  "\n];\n";
const tsPath = path.join(__dirname, "..", "src", "lib", "accounts", "countries.ts");
fs.writeFileSync(tsPath, ts);
console.log(`Wrote ${list.length} countries -> ${tsPath}`);
