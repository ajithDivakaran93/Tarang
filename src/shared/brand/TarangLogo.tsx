import { defaultTarangBrandAssets, type TarangBrandAssets } from '@/config/brand'

interface TarangLogoProps {
  variant?: 'full' | 'compact'
  surface?: 'light' | 'dark'
  assets?: TarangBrandAssets
  className?: string
  imageClassName?: string
}

export function TarangLogo({ variant = 'full', surface = 'light', assets = defaultTarangBrandAssets, className = '', imageClassName = '' }: TarangLogoProps) {
  const requestedAsset = variant === 'compact' ? assets.compact : assets.full
  const asset = requestedAsset ?? assets.full

  return (
    <span className={`inline-flex max-w-full items-center overflow-hidden rounded-lg bg-white ${surface === 'dark' ? 'ring-1 ring-white/20' : ''} ${className}`}>
      <img src={asset.src} alt={asset.alt} className={`block h-auto max-w-full object-contain ${imageClassName}`} />
    </span>
  )
}
