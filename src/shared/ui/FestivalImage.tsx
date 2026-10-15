import { useEffect, useState, type ImgHTMLAttributes } from 'react'

interface FestivalImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string | null | undefined
  frameClassName?: string
  fallbackLabel?: string
}

export function FestivalImage({
  src,
  alt = '',
  className = '',
  frameClassName = '',
  fallbackLabel = 'Festival image unavailable',
  ...props
}: FestivalImageProps) {
  const [failed, setFailed] = useState(!src)

  useEffect(() => setFailed(!src), [src])

  return (
    <span className={`block overflow-hidden bg-public-purple ${frameClassName}`}>
      {failed ? (
        <span
          role={alt ? 'img' : undefined}
          aria-label={alt || undefined}
          aria-hidden={alt ? undefined : true}
          className="festival-noise flex h-full min-h-40 w-full items-center justify-center px-6 text-center text-sm font-semibold text-white/75"
        >
          <span><span aria-hidden="true" className="mb-3 block text-3xl text-festival-cyan">✦</span>{alt ? fallbackLabel : ''}</span>
        </span>
      ) : (
        <img
          {...props}
          src={src ?? undefined}
          alt={alt}
          onError={() => setFailed(true)}
          className={`block h-full w-full object-cover ${className}`}
        />
      )}
    </span>
  )
}
