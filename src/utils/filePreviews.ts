export interface StlMesh {
  /** Flat array of triangle vertices: [x1,y1,z1, x2,y2,z2, x3,y3,z3, ...] */
  positions: Float32Array;
  /** Flat array of per-triangle normals: [nx,ny,nz, ...] */
  normals: Float32Array;
  triangleCount: number;
  size: { x: number; y: number; z: number };
  center: { x: number; y: number; z: number };
  radius: number;
}

/**
 * Parses both Binary and ASCII STL files into centered vertices + normals.
 */
export function parseStlBuffer(buffer: ArrayBuffer): StlMesh {
  const view = new DataView(buffer);
  const byteLen = buffer.byteLength;

  // Detect Binary vs ASCII STL
  let isBinary = false;
  if (byteLen >= 84) {
    const triCount = view.getUint32(80, true);
    if (84 + triCount * 50 === byteLen) {
      isBinary = true;
    }
  }

  let positions: Float32Array;
  let normals: Float32Array;
  let triangleCount = 0;

  if (isBinary) {
    triangleCount = view.getUint32(80, true);
    // Cap rendered triangles for ultra-smooth interactive preview on huge meshes
    const step = triangleCount > 25000 ? Math.ceil(triangleCount / 25000) : 1;
    const sampledCount = Math.ceil(triangleCount / step);
    positions = new Float32Array(sampledCount * 9);
    normals = new Float32Array(sampledCount * 3);

    let outP = 0;
    let outN = 0;
    for (let i = 0; i < triangleCount; i += step) {
      const off = 84 + i * 50;
      normals[outN++] = view.getFloat32(off, true);
      normals[outN++] = view.getFloat32(off + 4, true);
      normals[outN++] = view.getFloat32(off + 8, true);

      for (let v = 0; v < 3; v++) {
        const vOff = off + 12 + v * 12;
        positions[outP++] = view.getFloat32(vOff, true);
        positions[outP++] = view.getFloat32(vOff + 4, true);
        positions[outP++] = view.getFloat32(vOff + 8, true);
      }
    }
    triangleCount = sampledCount;
  } else {
    const text = new TextDecoder().decode(buffer);
    const verts: number[] = [];
    const norms: number[] = [];
    const facetRe =
      /facet\s+normal\s+([^\s]+)\s+([^\s]+)\s+([^\s]+)[\s\S]*?vertex\s+([^\s]+)\s+([^\s]+)\s+([^\s]+)[\s\S]*?vertex\s+([^\s]+)\s+([^\s]+)\s+([^\s]+)[\s\S]*?vertex\s+([^\s]+)\s+([^\s]+)\s+([^\s]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = facetRe.exec(text)) !== null) {
      norms.push(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));
      for (let k = 4; k <= 12; k++) {
        verts.push(parseFloat(m[k]));
      }
    }
    triangleCount = Math.floor(verts.length / 9);
    positions = new Float32Array(verts);
    normals = new Float32Array(norms);
  }

  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  if (!Number.isFinite(minX)) {
    minX = minY = minZ = 0;
    maxX = maxY = maxZ = 1;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const sx = maxX - minX;
  const sy = maxY - minY;
  const sz = maxZ - minZ;
  const radius = Math.max(0.0001, Math.hypot(sx, sy, sz) / 2);

  return {
    positions,
    normals,
    triangleCount,
    size: { x: sx, y: sy, z: sz },
    center: { x: cx, y: cy, z: cz },
    radius,
  };
}

export interface Rhino3dmInfo {
  version: string | null;
  thumbnailUrl: string | null;
}

/**
 * Extracts Rhino version header and any embedded PNG or Windows DIB (BMP) preview thumbnail
 * from a binary .3dm OpenNURBS file (100% offline, zero dependencies).
 */
export function parse3dmPreview(buffer: ArrayBuffer): Rhino3dmInfo {
  const bytes = new Uint8Array(buffer);
  let version: string | null = null;

  // Read ASCII header ("3D Geometry File Format       7" / "8")
  const headerSlice = bytes.subarray(0, Math.min(64, bytes.length));
  const headerStr = new TextDecoder('ascii', { fatal: false }).decode(headerSlice);
  const verMatch = headerStr.match(/3D Geometry File Format\s+([0-9.]+)/i);
  if (verMatch) {
    version = `Rhino ${verMatch[1]}`;
  }

  // Scan the first 512 KB for an embedded PNG thumbnail (89 50 4E 47 0D 0A 1A 0A ... IEND)
  const scanLimit = Math.min(bytes.length, 512 * 1024);
  for (let i = 0; i < scanLimit - 16; i++) {
    if (
      bytes[i] === 0x89 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x4e &&
      bytes[i + 3] === 0x47 &&
      bytes[i + 4] === 0x0d &&
      bytes[i + 5] === 0x0a &&
      bytes[i + 6] === 0x1a &&
      bytes[i + 7] === 0x0a
    ) {
      // Find PNG IEND chunk (49 45 4E 44 AE 42 60 82)
      for (let j = i + 8; j < Math.min(bytes.length - 8, i + 400 * 1024); j++) {
        if (
          bytes[j] === 0x49 &&
          bytes[j + 1] === 0x45 &&
          bytes[j + 2] === 0x4e &&
          bytes[j + 3] === 0x44 &&
          bytes[j + 4] === 0xae &&
          bytes[j + 5] === 0x42 &&
          bytes[j + 6] === 0x60 &&
          bytes[j + 7] === 0x82
        ) {
          const pngBlob = new Blob([bytes.subarray(i, j + 8)], { type: 'image/png' });
          return { version, thumbnailUrl: URL.createObjectURL(pngBlob) };
        }
      }
    }
  }

  // Scan the first 512 KB for an embedded Windows BITMAPINFOHEADER (40-byte header: 28 00 00 00)
  // used by Rhino 5/6/7/8 for preview thumbnails
  const view = new DataView(buffer);
  for (let i = 32; i < scanLimit - 40; i++) {
    if (bytes[i] === 0x28 && bytes[i + 1] === 0x00 && bytes[i + 2] === 0x00 && bytes[i + 3] === 0x00) {
      const w = view.getInt32(i + 4, true);
      const h = Math.abs(view.getInt32(i + 8, true));
      const planes = view.getUint16(i + 12, true);
      const bpp = view.getUint16(i + 14, true);
      const compression = view.getUint32(i + 16, true);
      if (
        w >= 64 &&
        w <= 1024 &&
        h >= 64 &&
        h <= 1024 &&
        planes === 1 &&
        (bpp === 24 || bpp === 32) &&
        compression === 0
      ) {
        const rowSize = Math.floor((bpp * w + 31) / 32) * 4;
        const pixelBytes = rowSize * h;
        const dibLen = 40 + pixelBytes;
        if (i + dibLen <= bytes.length) {
          // Wrap DIB in a 14-byte BMP file header
          const bmp = new Uint8Array(14 + dibLen);
          const bmpView = new DataView(bmp.buffer);
          bmp[0] = 0x42; // 'B'
          bmp[1] = 0x4d; // 'M'
          bmpView.setUint32(2, 14 + dibLen, true);
          bmpView.setUint32(10, 14 + 40, true);
          bmp.set(bytes.subarray(i, i + dibLen), 14);
          const bmpBlob = new Blob([bmp], { type: 'image/bmp' });
          return { version, thumbnailUrl: URL.createObjectURL(bmpBlob) };
        }
      }
    }
  }

  return { version, thumbnailUrl: null };
}
