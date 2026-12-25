// Executed in Chromium via scripts/render-charms.mjs. All distances are in
// artwork units. The source is a 96-unit print inside a 112-unit clear blank.
export async function castCharm(svg) {
  const px = 8
  const n = 112 * px
  const print = new OffscreenCanvas(n, n)
  const ctx = print.getContext('2d')
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await image.decode()
  ctx.drawImage(image, 8 * px, 7 * px, 96 * px, 96 * px)
  const ink = ctx.getImageData(0, 0, n, n).data
  const result = ctx.createImageData(n, n)

  // Propagate the coordinates of the nearest cut edge in two sweeps. The
  // nearest ink pixel also determines the color refracted along a clear edge.
  const edge = new Int32Array(n * n).fill(-1)
  const distance = new Float32Array(n * n).fill(1e6)
  const inside = i => ink[i * 4 + 3] >= 128
  function markOutline() {
    const neighbors = [-1, 1, -n, n]
    for (let i = n; i < edge.length - n; i++) {
      if (!inside(i) || neighbors.every(step => inside(i + step))) continue
      edge[i] = i
      distance[i] = 0
    }
  }

  function extendEdge(i, neighbors) {
    const x = i % n
    const y = Math.floor(i / n)
    for (const step of neighbors) {
      const near = edge[i + step]
      if (near < 0) continue
      const d = (near % n - x) ** 2 + (Math.floor(near / n) - y) ** 2
      if (d < distance[i]) {
        edge[i] = near
        distance[i] = d
      }
    }
  }

  function sweep(start, end, dir) {
    const neighbors = [-dir, -n * dir, -n * dir + 1, -n * dir - 1]
    for (let i = start; i !== end; i += dir) {
      if (distance[i]) extendEdge(i, neighbors)
    }
  }

  markOutline()
  sweep(n, edge.length - n, 1)
  sweep(edge.length - n, n, -1)
  for (let i = 0; i < distance.length; i++) {
    distance[i] = (inside(i) ? -1 : 1) * Math.sqrt(distance[i]) / px
  }

  const clamp = t => Math.min(1, Math.max(0, t))
  const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t))
  const peak = (x, width) => Math.exp(-((x / width) ** 2))
  const rim = 5.3
  const shift = Math.round(2.1 * px) * n + Math.round(0.83 * px)
  const normalStep = px * 2

  function writePixel(i, { tone, reflection, opacity, glass = 0 }) {
    const inkIndex = (distance[i] > 0 ? edge[i] : i) * 4
    for (let c = 0; c < 3; c++) {
      const dye = ink[inkIndex + c] / 255
      const transmitted = tone * dye + glass * (0.6 + c * 0.12)
      result.data[i * 4 + c] = 255 * (transmitted + reflection * (1 - 0.66 * transmitted))
    }
    result.data[i * 4 + 3] = 255 * opacity
  }

  function bevel(d, sun, strip, bounce) {
    const sheen = peak(d - 4.3, 0.43) * (0.43 + 0.77 * sun + 0.54 * strip)
      + peak(d - 2.4, 0.93) * (0.07 + 0.86 * sun + 0.31 * strip)
    const lip = d > 4.8
    return {
      glass: lip ? 0 : 0.14 + 0.36 * peak(d - 1.2, 1.8),
      tone: (0.32 + 0.28 * bounce + 0.48 * peak(d - 0.82, 0.58)) * (lip ? 0.4 : 1),
      reflection: (0.06 + sheen + 0.16 * peak(d - 1.87, 0.39)) * (lip ? 0.38 : 1),
      opacity: 0.25 + 0.53 * peak(d - 4.5, 1.14) + sheen,
    }
  }

  function shade(i) {
    const d = distance[i]
    const back = distance[i - shift] - rim
    // Only the front or the offset back of the acrylic can cover this pixel.
    if (Math.min(d - rim, back) > 0) return

    const nx = (distance[i + normalStep] - distance[i - normalStep]) / 4
    const ny = (distance[i + n * normalStep] - distance[i - n * normalStep]) / 4
    const key = -0.55 * nx - 0.835 * ny
    const strip = 0.44 * peak(nx - 0.999, 0.032) + 0.91 * peak(key + 0.975, 0.082)
    if (d > rim) {
      writePixel(i, {
        opacity: 0.75,
        tone: 0.38 + 0.45 * peak(back + 1.2, 0.4),
        reflection: 0.24 * peak(back + 1.2, 0.55) * (0.6 + strip),
      })
      return
    }
    if (d > 0) {
      const sun = 0.94 * peak(key - 0.995, 0.082) + 0.56 * peak(ny + 0.99, 0.045)
      writePixel(i, bevel(d, sun, strip, clamp(-key)))
      return
    }

    // The broad window reflection grazes the resin, staying clear of the print.
    const x = (i % n / px - 56) / 48
    const y = (Math.floor(i / n) / px - 55) / 48
    const windowY = y + 0.41 * x + 0.11 * x * x
    const sash = 1 - 0.83 * peak(x + 0.3, 0.013) - 0.6 * peak(x + 0.65, 0.012)
    const roof = (0.036 * peak(windowY + 0.61, 0.38)
      + 0.15 * smooth((-windowY - 0.77) / 0.06) * peak(windowY + 0.8, 0.28)) * sash
    const printEdge = smooth((d + 4.6) / 4.9)
    const border = peak(d + 0.5, 0.66)
    writePixel(i, {
      opacity: 0.945,
      tone: 1 - 0.058 * y - 0.015 * x - 0.23 * printEdge,
      reflection: roof + printEdge * (0.09 + 0.29 * clamp(key)) + border * 0.24 * clamp(-key),
    })
  }

  for (let i = shift; i < distance.length - n * normalStep; i++) shade(i)
  ctx.putImageData(result, 0, 0)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 336
  const out = canvas.getContext('2d')
  out.imageSmoothingQuality = 'high'
  out.drawImage(print, 0, 0, 336, 336)
  return canvas.toDataURL('image/webp', 0.93)
}
