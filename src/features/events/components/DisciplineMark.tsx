import { disciplineMotif } from '../services/eventCardPresentation'

/** Abstract discipline marks, not event photography or the Tarang logo. */
export function DisciplineMark({ category, className = 'bg-primary/5 text-primary' }: { category: string; className?: string }) {
  const motif = disciplineMotif(category)
  return <span aria-hidden="true" className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl ${className}`}>
    <svg viewBox="0 0 48 48" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {motif === 'music' ? <><path d="M18 34V13l19-4v21M18 18l19-4"/><ellipse cx="12.5" cy="34" rx="5.5" ry="4"/><ellipse cx="31.5" cy="30" rx="5.5" ry="4"/></> :
       motif === 'dance' ? <><circle cx="25" cy="9" r="3"/><path d="M25 14c-7 5-12 7-17 3m17-3c5 6 9 6 15 1M24 15l-4 12 11 4 6 9M20 27l-9 12M15 29c-4-1-6-4-7-8M30 22c5 2 7 5 7 8"/></> :
       motif === 'art' ? <><path d="M25 7C14 7 7 14 7 24s8 17 18 17c5 0 7-3 5-7s-1-5 4-5h3c5 0 5-5 4-9C39 12 33 7 25 7Z"/><circle cx="17" cy="17" r="2"/><circle cx="26" cy="14" r="2"/><circle cx="34" cy="20" r="2"/><circle cx="14" cy="26" r="2"/></> :
       motif === 'word' ? <><path d="M7 12c7-2 13 0 17 4 4-4 10-6 17-4v24c-7-2-13 0-17 4-4-4-10-6-17-4ZM24 16v24M12 20l7 2m-7 4 7 2m10-6 7-2m-7 8 7-2"/></> :
       motif === 'film' ? <><rect x="7" y="17" width="34" height="23" rx="2"/><path d="m7 17-2-8 33-5 2 8ZM14 8l5 7m6-9 5 7M7 24h34m-21 4 9 5-9 5Z"/></> :
       motif === 'stage' ? <><path d="M7 9h34v30H7ZM7 9c12 4 15 14 4 23M41 9c-12 4-15 14-4 23M11 32v7m26-7v7M17 39h14"/><path d="M24 15v6m-3-3h6"/></> :
       <><path d="M24 5c1 12 7 18 19 19-12 1-18 7-19 19-1-12-7-18-19-19C17 23 23 17 24 5Z"/><circle cx="24" cy="24" r="4"/></>}
    </svg>
  </span>
}
