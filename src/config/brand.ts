export interface BrandImageAsset {
  src: string
  alt: string
}

export interface TarangBrandAssets {
  full: BrandImageAsset
  compact?: BrandImageAsset
}

// This is the supplied current-edition artwork. Future edition configuration can
// inject a different asset set without changing the TarangLogo component.
export const defaultTarangBrandAssets: TarangBrandAssets = {
  full: {
    src: '/brand/tarang-logo-season-3.jpg',
    alt: 'Official Tarang logo',
  },
}
