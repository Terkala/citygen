import { expect, test } from "bun:test";
import { boxKit, generateCity } from "../src/core";
import { fillBlock, footprint, overlaps, type BlockShape } from "../src/core/blocks";
import { flatTerrain } from "../src/core/data";

const keys = ["fitWidths", "fitDepths", "cornerFirst", "attachedRows", "alignFronts", "pedestrianAlleys"] as const;
const all = Object.fromEntries(keys.map((key) => [key, true]));
const city = { seed: 5, block: 75, core: 0.95, downtown: 0.46, parks: 0.28, parking: 0.05, irregular: 0.65, density: 1, crossStreet: false };

test("each frontage control works alone and preserves zoning and other districts", () => {
  const base = generateCity(city);
  const outside = (c: typeof base) => c.buildings.filter((b) => !b.block || !["shops", "downtown"].includes(b.district));
  for (const key of keys) {
    expect(base.settings[key]).toBe(false);
    const changed = generateCity({ ...city, [key]: true });
    expect(changed.plan).toEqual(base.plan);
    expect(changed.blocks).toEqual(base.blocks);
    expect(outside(changed)).toEqual(outside(base));
    expect(changed.buildings).not.toEqual(base.buildings);
  }
});

test("a supplied kit retains its authored sizes", () => {
  const kit = boxKit();
  const sizes = new Map(kit.buildings.map((b) => [b.id, b.size]));
  for (const b of generateCity({ ...city, kit, ...all }).buildings)
    expect([b.width, b.depth]).toEqual(sizes.get(b.id));
});

test("all 64 combinations respect parcels, reservations and the optional passage", () => {
  const terrain = flatTerrain({ width: 100, depth: 80, spacing: 1, layers: [] });
  const block: BlockShape = {
    key: "test", nodes: [], sides: [], area: 4800, centre: [40, 30], height: 0,
    outline: [[0, 0], [80, 0], [80, 60], [0, 60]],
  };
  const kit = boxKit();
  const lot = footprint(22, 22, 0, 1, 8, 8);
  const passage = footprint(40, 30, 0, 1, 3, 60);
  for (let mask = 0; mask < 64; mask++) {
    const frontage = Object.fromEntries(keys.map((key, i) => [key, !!(mask & (1 << i))]));
    const options = { frontage, reserved: [lot] };
    const fill = fillBlock(terrain, kit, block, "downtown", 17, options);
    expect(fill.stamps.length).toBeGreaterThan(0);
    expect(fillBlock(terrain, kit, block, "downtown", 17, options)).toEqual(fill);
    const occupied = frontage.pedestrianAlleys ? [lot, passage] : [lot];
    for (const stamp of fill.stamps) {
      const size = kit.buildings.find((b) => b.id === stamp.block)!.size;
      const [w, d] = stamp.size ?? size;
      if (!frontage.fitWidths) expect(w).toBe(size[0]);
      if (!frontage.fitDepths) expect(d).toBe(size[1]);
      const quad = footprint(stamp.at[0], stamp.at[2], Math.sin(stamp.yaw!), Math.cos(stamp.yaw!), w, d);
      expect(quad.every(([x, z]) => x >= -1e-8 && x <= 80 + 1e-8 && z >= -1e-8 && z <= 60 + 1e-8)).toBe(true);
      expect(occupied.some((other) => overlaps(quad, other))).toBe(false);
      occupied.push(quad);
    }
  }
});
