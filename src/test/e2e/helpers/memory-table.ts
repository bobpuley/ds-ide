/** One row of GNU ld's memory-region table: region, used size, region size, percentage used. */
export type RegionRow = readonly [region: string, used: string, size: string, percent: string];

/** What `make` prints when the linker runs with --print-memory-usage. */
export function memoryRegionTable(rows: readonly RegionRow[]): string {
  const line = ([region, used, size, percent]: RegionRow): string =>
    `${`${region}:`.padStart(17)}${used.padStart(12)}${size.padStart(11)}${percent.padStart(11)}`;
  return ['Memory region         Used Size  Region Size  %age Used', ...rows.map(line), ''].join('\n');
}
