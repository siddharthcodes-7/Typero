import { useEffect, useState } from 'react'

export const click = (selector: string) => document.querySelector<HTMLButtonElement>(selector)?.click()

export function useDomValue(selector: string, attribute?: string, initial = '') {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    const target = document.querySelector(selector)
    if (!target) return
    const read = () => setValue(attribute ? target.getAttribute(attribute) ?? '' : target.textContent ?? '')
    const observer = new MutationObserver(read)
    observer.observe(target, attribute ? { attributes: true, attributeFilter: [attribute] } : { childList: true, subtree: true, characterData: true })
    read()
    return () => observer.disconnect()
  }, [selector, attribute])
  return value
}

export function useSaveRevision(keys?: readonly string[]) {
  const [revision, update] = useState(0)
  useEffect(() => {
    const refresh = (event: Event) => {
      const key = event instanceof StorageEvent ? event.key : (event as CustomEvent<string>).detail
      if (!keys || !key || keys.includes(key)) update(n => n + 1)
    }
    for (const event of ['storage', 'typero:save', 'typero:cloud-synced']) window.addEventListener(event, refresh)
    return () => {
      for (const event of ['storage', 'typero:save', 'typero:cloud-synced']) window.removeEventListener(event, refresh)
    }
  }, [keys])
  return revision
}
