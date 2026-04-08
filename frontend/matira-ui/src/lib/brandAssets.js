const BASE = import.meta.env.VITE_ASSET_BASE_URL || 'http://localhost:8000/assests'

export const assetUrl = (filename) => `${BASE}/${encodeURIComponent(filename)}`

export const BRAND_ASSETS = {
  logo: assetUrl('LOGO.png'),
  heroFallbacks: [
    assetUrl('500 ml black mustard oil.jpg'),
    assetUrl('250 gm mix dry fruits and nuts zip pouch.jpg'),
    assetUrl('100 gm mix dry fruits and nuts zip pouch.jpg'),
    assetUrl('450 ml Ghee side sticker_matira.jpg'),
    assetUrl('950 ml Ghee side sticker_matira.jpg'),
    assetUrl('180 ml Ghee side sticker_matira.jpg'),
  ],
  heroByPage: {
    Dashboard: assetUrl('500 ml black mustard oil.jpg'),
    Products: assetUrl('250 gm mix dry fruits and nuts zip pouch.jpg'),
    Purchases: assetUrl('100 gm mix dry fruits and nuts zip pouch.jpg'),
    Packaging: assetUrl('450 ml Ghee side sticker_matira.jpg'),
    Sales: assetUrl('950 ml Ghee side sticker_matira.jpg'),
    Gifting: assetUrl('180 ml Ghee side sticker_matira.jpg'),
  },
}

export function getProductImage(productName = '', category = '') {
  const name = String(productName).toLowerCase()
  const cat = String(category).toLowerCase()

  if (name.includes('mustard') || cat.includes('oil')) {
    return assetUrl('500 ml black mustard oil.jpg')
  }
  if (name.includes('ghee')) {
    return assetUrl('450 ml Ghee side sticker_matira.jpg')
  }
  if (name.includes('dry') || name.includes('nuts') || name.includes('mix')) {
    return assetUrl('250 gm mix dry fruits and nuts zip pouch.jpg')
  }
  return assetUrl('180 ml Ghee side sticker_matira.jpg')
}
