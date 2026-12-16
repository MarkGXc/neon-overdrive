/**
 * SpatialHash — O(1) spatial grid for high-entity-count 2D collision & neighbor lookup.
 */
export class SpatialHash {
  constructor(cellSize = 84) {
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
    this.buckets = new Map();
  }

  clear() {
    for (const arr of this.buckets.values()) {
      arr.length = 0;
    }
  }

  _key(cx, cy) {
    // Pack signed 16-bit ints safely into a unique numeric key
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  insert(entity) {
    const cx = Math.floor(entity.x * this.invCellSize);
    const cy = Math.floor(entity.y * this.invCellSize);
    const key = this._key(cx, cy);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = [];
      this.buckets.set(key, bucket);
    }
    bucket.push(entity);
  }

  query(x, y, radius, out = []) {
    out.length = 0;
    const minX = Math.floor((x - radius) * this.invCellSize);
    const maxX = Math.floor((x + radius) * this.invCellSize);
    const minY = Math.floor((y - radius) * this.invCellSize);
    const maxY = Math.floor((y + radius) * this.invCellSize);

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const bucket = this.buckets.get(this._key(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          out.push(bucket[i]);
        }
      }
    }
    return out;
  }

  findNearest(x, y, maxRadius, filterFn = null) {
    const r = maxRadius;
    const minX = Math.floor((x - r) * this.invCellSize);
    const maxX = Math.floor((x + r) * this.invCellSize);
    const minY = Math.floor((y - r) * this.invCellSize);
    const maxY = Math.floor((y + r) * this.invCellSize);

    let best = null;
    let bestDistSq = r * r;

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const bucket = this.buckets.get(this._key(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          const e = bucket[i];
          if (e.dead) continue;
          if (filterFn && !filterFn(e)) continue;
          const dx = e.x - x;
          const dy = e.y - y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = e;
          }
        }
      }
    }
    return best;
  }
}
