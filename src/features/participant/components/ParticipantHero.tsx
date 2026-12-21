import type { ReactNode } from 'react'
import { FestivalImage } from '@/shared/ui/FestivalImage'

interface ParticipantHeroProps {
  title: string
  eyebrow?: string
  description?: string
  children?: ReactNode
  image?: '/media/tarang-stage.webp' | '/media/tarang-kathakali.webp' | '/media/tarang-ensemble.webp'
}

/** Uses the approved festival photographs as ambience; never represents a specific event. */
export function ParticipantHero({ title, eyebrow, description, children, image = '/media/tarang-stage.webp' }: ParticipantHeroProps) {
  return <header className="participant-hero relative isolate overflow-hidden rounded-[1.5rem] bg-public-deep px-4 py-4 text-white sm:px-6 sm:py-5">
    <FestivalImage src={image} alt="" loading="eager" frameClassName="participant-hero-image pointer-events-none absolute inset-y-0 right-0 w-[72%] sm:w-[54%]" className="object-center" />
    <div aria-hidden="true" className="participant-hero-shade pointer-events-none absolute inset-0" />
    <div className="relative flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.14em] text-festival-cyan">{eyebrow}</p>}
        <h1 className="mt-1 break-words text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 max-w-lg text-sm leading-6 text-white/90">{description}</p>}
      </div>
      {children && <div className="relative w-full min-w-0 sm:w-auto sm:max-w-sm">{children}</div>}
    </div>
  </header>
}
