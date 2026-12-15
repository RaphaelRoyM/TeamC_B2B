// Placeholder gallery: 3 generated images per product so the UI works before real photos exist.
// TODO: replace with real URLs, e.g. product.images from the database / Supabase Storage.
const tints = ['#dfe4e6', '#e8e2cf', '#d5dfe6']

export function productImages(sku: string): string[] {
  return tints.map((bg, i) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="${bg}"/><text x="200" y="195" font-family="sans-serif" font-size="34" font-weight="700" text-anchor="middle" fill="#2F4858">${sku}</text><text x="200" y="235" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#4b5963">photo ${i + 1} of ${tints.length}</text></svg>`
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
  })
}