self.addEventListener('message', async ({data: url}: MessageEvent<string>) => {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Unable to load word list (${response.status})`)
    self.postMessage({list: await response.json()})
  } catch (error) {
    self.postMessage({error: error instanceof Error ? error.message : 'Unable to load the word list'})
  }
})
