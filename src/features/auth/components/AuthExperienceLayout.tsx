import type { ReactNode } from 'react'
import { TarangLogo } from '@/shared/brand/TarangLogo'
import { FestivalImage } from '@/shared/ui/FestivalImage'

interface AuthExperienceLayoutProps {
  eyebrow: string
  title: string
  description: string
  children: ReactNode
}

export function AuthExperienceLayout({ eyebrow, title, description, children }: AuthExperienceLayoutProps) {
  return (
    <div className="min-h-screen overflow-hidden bg-background lg:grid lg:grid-cols-[minmax(24rem,0.9fr)_minmax(32rem,1.1fr)]">
      <aside className="relative isolate flex min-h-40 overflow-hidden bg-public-deep px-4 py-5 text-white sm:min-h-56 sm:px-8 sm:py-8 lg:min-h-screen lg:items-center lg:px-12 xl:px-16">
        <FestivalImage src="/media/tarang-kathakali.webp" alt="" loading="lazy" frameClassName="absolute inset-0 h-full opacity-30" className="object-cover object-center" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-public-deep via-public-purple/90 to-public-deep/75" />
        <div aria-hidden="true" className="festival-grid absolute inset-0 opacity-35" />
        <div aria-hidden="true" className="motion-ambient absolute -left-20 -top-24 h-64 w-64 rounded-full border-[42px] border-white/5" />
        <div aria-hidden="true" className="absolute -bottom-60 -right-48 h-[28rem] w-[28rem] rounded-full border-[72px] border-accent/10" />
        <div aria-hidden="true" className="absolute right-[14%] top-[18%] h-2.5 w-2.5 rounded-full bg-festival-cyan shadow-[38px_24px_0_rgba(243,54,114,0.48),-42px_60px_0_rgba(255,255,255,0.22)]" />

        <div className="motion-enter relative z-10 mx-auto w-full max-w-xl lg:mx-0">
          <TarangLogo surface="dark" className="w-full max-w-[17rem] sm:max-w-sm lg:max-w-md" />
          <div className="mt-8 hidden sm:block lg:mt-14">
            <div className="mb-5 h-1 w-14 rounded-full bg-festival-cyan" />
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-white/70">One community. Every edition.</p>
            <h2 className="mt-4 max-w-lg text-3xl font-bold leading-tight tracking-[-0.025em] lg:text-5xl">A vibrant home for Kerala's technology arts community.</h2>
            <p className="mt-5 max-w-lg text-base leading-7 text-white/75 lg:text-lg">Your global Tarang identity stays with you while each festival edition creates a fresh experience.</p>
          </div>
        </div>
      </aside>

      <main className="flex items-start justify-center px-4 py-7 sm:px-8 sm:py-12 lg:min-h-screen lg:items-center lg:px-12 xl:px-20">
        <div className="motion-enter-delay w-full max-w-xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">{eyebrow}</p>
          <h1 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.025em] text-text-primary sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-text-secondary sm:text-base">{description}</p>
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  )
}
