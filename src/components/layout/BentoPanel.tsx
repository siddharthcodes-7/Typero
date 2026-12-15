import type { ComponentProps } from 'react'

export function BentoPanel({ className = '', ...props }: ComponentProps<'section'>) {
  return <section className={'bento-panel ' + className} {...props} />
}

export function AmbientBackdrop({ className = '', ...props }: ComponentProps<'div'>) {
  return <div className={'ambient-backdrop ' + className} {...props} />
}

export function PageTitle({ title, description }: {title: string; description?: string}) {
  return <header className="page-title"><h1>{title}</h1>{description && <p>{description}</p>}</header>
}
