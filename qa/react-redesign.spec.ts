import { test, expect, type Page, type TestInfo } from '@playwright/test'

const username = 'typero_qa'
const shot = async (page: Page, info: TestInfo, name: string, animations: 'disabled' | 'allow' = 'disabled') => {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await expect(page.locator('html[data-sweep]')).toHaveCount(0, {timeout: 7000})
  await page.waitForTimeout(850)
  await page.screenshot({path: info.outputPath(name + '.png'), animations})
}
const humanType = async (page: Page, text: string) => {
  const started = Date.now()
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const hold = 16 + ((i * 7) % 10)
    const key = ch === '\n' ? 'Enter' : ch
    await page.keyboard.down(key)
    await page.waitForTimeout(hold)
    await page.keyboard.up(key)
    if (i < text.length - 1) {
      const jitter = ((i * 19) % 24) - 12
      const targetAt = started + (i + 1) * 118 + jitter
      const remaining = targetAt - Date.now()
      if (remaining > 6) await page.waitForTimeout(remaining)
    }
  }
}
const enter = async (page: Page, getText: string) => {
  const text = await page.evaluate(source => window.eval(source) as string, getText)
  await page.locator('#lesson').focus()
  await humanType(page, text)
}
const fit = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)

test('monkeytype Type mode, official word lists, keymap, results in Obsidian and Aveno', async ({page}, info) => {
  const errors: string[] = []
  const failedRequests: string[] = []
  const monkeyRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('response', response => {
    const path = new URL(response.url()).pathname
    if (path.startsWith('/data/monkeytype/')) monkeyRequests.push(`${response.status()} ${path}`)
    if (response.status() >= 400 && !path.endsWith('favicon.ico')) failedRequests.push(`${response.status()} ${path}`)
  })
  await page.addInitScript(name => {
    if (!localStorage.getItem('typero.username')) localStorage.setItem('typero.username', name)
  }, username)
  await page.setViewportSize({width: 1440, height: 900})
  await page.goto('/')

  const navLinks = page.getByRole('navigation', {name: 'Workspace'}).getByRole('link')
  await expect(navLinks).toHaveText(['Type', 'Type Practice', 'Learn', 'Race', 'Progress'])
  await expect(navLinks.nth(0)).toHaveAttribute('aria-current', 'page')
  await expect(navLinks.nth(0)).toHaveCSS('color', 'rgb(255, 55, 95)')
  await expect(page.locator('.monkey-caret')).toHaveCSS('background-color', 'rgb(255, 55, 95)')
  await expect(page.locator('.monkey-word').first()).toBeVisible()
  await expect(page.locator('.monkey-keyboard')).toBeVisible()

  await page.getByRole('button', {name: '@ punctuation'}).click()
  await page.getByRole('button', {name: '# numbers'}).click()
  await expect(page.getByRole('button', {name: '@ punctuation'})).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', {name: '# numbers'})).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', {name: 'Custom test duration'}).click()
  const durDialog = page.getByRole('dialog', {name: 'Test Duration'})
  await expect(durDialog).toBeVisible()
  await durDialog.getByRole('spinbutton').fill('45')
  await durDialog.getByRole('button', {name: /Apply/}).click()
  await expect(durDialog).toBeHidden()
  await expect(page.getByRole('button', {name: '45', exact: true})).toBeVisible()

  await page.getByRole('radio', {name: 'words', exact: true}).click()
  await expect(page.getByRole('button', {name: '100', exact: true})).toBeVisible()
  await page.getByRole('button', {name: '100', exact: true}).click()
  await page.getByRole('button', {name: /Select word list:/}).click()
  const langDialog = page.getByRole('dialog', {name: 'Word List'})
  await expect(langDialog).toBeVisible()
  await langDialog.getByRole('combobox', {name: 'Search language'}).fill('10k')
  await langDialog.getByRole('option', {name: /english 10k/}).click()
  await expect(langDialog).toBeHidden()
  await expect(page.getByRole('button', {name: /Select word list: english 10k/})).toBeVisible()
  await expect(page.locator('.monkey-word')).toHaveCount(100)

  await page.locator('.wordmark').waitFor()
  await expect(page.locator('.wordmark')).toHaveText('typero')
  await expect(page.locator('.wordmark img, .wordmark svg')).toHaveCount(0)
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', '/t-logo/typing-logo.svg')
  const iconCheck = await page.evaluate(async () => {
    const [svgRes, pngRes] = await Promise.all([fetch('/t-logo/typing-logo.svg'), fetch('/t-logo/icon-192.png')])
    return { svg: svgRes.status, png: pngRes.status }
  })
  expect(iconCheck).toEqual({ svg: 200, png: 200 })

  const words100 = await page.locator('.monkey-word').evaluateAll(els => els.map(el => el.textContent ?? ''))
  const initialCaretTransform = await page.locator('.monkey-caret').evaluate(el => getComputedStyle(el).transform)
  await humanType(page, words100[0] + ' ')
  await humanType(page, words100[1] + 'xy')
  await page.waitForTimeout(110)
  const extraCheck = await page.evaluate(() => {
    const w1 = document.querySelector('[data-word="1"]')!
    const w2 = document.querySelector('[data-word="2"]')!
    const chars = w1.querySelectorAll('[data-char]')
    const lastChar = chars[chars.length - 1]
    const caret = document.querySelector('.monkey-caret')!
    return {
      caretDrift: Math.abs(caret.getBoundingClientRect().left - lastChar.getBoundingClientRect().right),
      gapBetweenWords: w2.getBoundingClientRect().left - w1.getBoundingClientRect().right,
    }
  })
  expect(extraCheck.caretDrift).toBeLessThanOrEqual(2.5)
  expect(extraCheck.gapBetweenWords).toBeGreaterThan(4)

  await page.keyboard.press('Space')
  await page.waitForTimeout(110)
  const word3StartDrift = await page.evaluate(() => {
    const firstChar = document.querySelector('[data-word="2"] [data-char="0"]')!
    const caret = document.querySelector('.monkey-caret')!
    return Math.abs(caret.getBoundingClientRect().left - firstChar.getBoundingClientRect().left)
  })
  expect(word3StartDrift).toBeLessThanOrEqual(2.5)

  for (let i = 2; i < 18; i++) {
    await humanType(page, words100[i] + ' ')
  }
  const activeCaretTransform = await page.locator('.monkey-caret').evaluate(el => getComputedStyle(el).transform)
  expect(activeCaretTransform).not.toBe(initialCaretTransform)
  await expect(page.locator('.monkey-live-counter')).toHaveCSS('color', 'rgb(255, 55, 95)')
  await expect(page.locator('.monkey-live-counter')).toHaveText('18/100')
  await expect(page.locator('.monkey-toolbar-wrap')).toHaveClass(/is-faded/)
  await shot(page, info, '00a_monkey_typing_dark')

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', {name: 'Command palette'})).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.monkey-toolbar-wrap')).not.toHaveClass(/is-faded/)

  await page.getByRole('button', {name: /Keyboard On/}).click()
  await expect(page.locator('.monkey-keyboard')).toHaveCount(0)
  await page.getByRole('button', {name: /Keyboard Off/}).click()
  await expect(page.locator('.monkey-keyboard')).toBeVisible()

  await page.getByRole('region', {name: /Word stream/}).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.locator('.monkey-live-counter')).not.toHaveClass(/is-visible/)

  await page.getByRole('radio', {name: 'quote', exact: true}).click()
  await expect(page.locator('.monkey-lang-trigger')).toContainText('english quotes')
  await expect(page.locator('.monkey-word').first()).toBeVisible()

  await page.getByRole('radio', {name: 'zen', exact: true}).click()
  await expect(page.getByRole('button', {name: /Shift \+ Enter to finish zen/})).toBeVisible()

  await page.getByRole('radio', {name: 'custom', exact: true}).click()
  await page.getByRole('button', {name: 'change', exact: true}).click()
  const customDialog = page.getByRole('dialog', {name: 'Custom Text'})
  await expect(customDialog).toBeVisible()
  await customDialog.locator('textarea').fill('alpha beta gamma')
  await customDialog.getByRole('button', {name: 'Use Text'}).click()
  await expect(customDialog).toBeHidden()
  await humanType(page, 'alpha beta gamma')

  await expect(page.getByRole('region', {name: 'Test results'})).toBeVisible()
  await expect(page.locator('.monkey-wpm-giant')).toHaveCSS('color', 'rgb(255, 55, 95)')
  await expect(page.locator('.monkey-substats dd').nth(1)).not.toHaveText('0%')
  await expect(page.locator('.monkey-chart-svg')).toBeVisible()
  await shot(page, info, '00b_monkey_results_dark')

  await page.getByRole('button', {name: /Next Test/}).click()
  await expect(page.locator('.monkey-word').first()).toBeVisible()
  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('radio', {name: 'words', exact: true}).click()
  await page.getByRole('button', {name: '10', exact: true}).click()
  await expect(page.getByRole('radio', {name: 'words', exact: true})).not.toHaveCSS('color', 'rgb(255, 255, 255)')
  await page.mouse.move(10, 10)
  await shot(page, info, '00c_monkey_typing_light')

  expect(monkeyRequests.some(req => req.startsWith('200 /data/monkeytype/languages/english.json'))).toBe(true)
  expect(monkeyRequests.some(req => req.startsWith('200 /data/monkeytype/languages/english_10k.json'))).toBe(true)
  expect(monkeyRequests.some(req => req.startsWith('200 /data/monkeytype/quotes/english.json'))).toBe(true)
  expect(failedRequests).toEqual([])
  expect(errors).toEqual([])
})

test('typing practice, real glass, paired themes, and post-run progress', async ({page}, info) => {
  const errors: string[] = []
  const introRequests: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('request', request => {
    if (new URL(request.url()).pathname.endsWith('/T-Intro.mp4')) introRequests.push(request.url())
  })
  await page.addInitScript(name => {
    if (!localStorage.getItem('typero.username')) localStorage.setItem('typero.username', name)
  }, username)
  await page.route('**/data/python-hard.json', route => route.fulfill({
    json: [{title:'Count matches', code:'def count_matches(items):\n    return sum(x > 0 for x in items)'}],
  }))
  await page.goto('/practice')
  await expect(page.getByRole('link', {name:'Typero home'})).toBeVisible()
  await expect(page.getByRole('heading', {name:'Type Practice'})).toHaveClass(/sr-only/)
  const editor = (await page.locator('.editor__in').boundingBox())!
  expect(editor.width).toBeGreaterThan(1050)
  expect(editor.height).toBeGreaterThan(650)
  await expect(page.locator('#code .cur')).toBeVisible()
  await expect(page.locator('#typeroIntroSplash')).toHaveCount(0)
  expect(introRequests).toEqual([])
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.typing-controls [data-glass-ready]').first()).toBeAttached()
  await expect(page.getByRole('navigation', {name:'Workspace'}).getByRole('link', {name:'Type Practice', exact: true})).toHaveCSS('color', 'rgb(255, 55, 95)')
  await expect(page.locator('.run-stat-primary dd')).toHaveCSS('color', 'rgb(255, 55, 95)')
  await expect(page.locator('.caret')).toHaveCSS('background-color', 'rgb(255, 55, 95)')
  await expect(page.locator('.code-line').filter({has:page.locator('.cur')})).toHaveCSS('box-shadow', /rgb\(250, 36, 60\)/)
  await expect(page.locator('.difficulty-glass .status-glass')).toHaveCSS('color', 'rgb(255, 55, 95)')
  await shot(page, info, '01_typing_dark')
  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('typero-theme'))).toBe('light')
  await expect(page.locator('.run-stat-primary dd')).toHaveCSS('color', 'rgb(57, 53, 36)')
  await shot(page, info, '02_typing_light')
  await page.getByRole('button', {name: /^Settings/}).click()
  await expect(page.getByRole('switch', {name: 'Auto-indent'})).toBeChecked()
  await page.getByRole('radio', {name: 'Hard', exact: true}).click()
  await expect(page.locator('#diffBadge')).toHaveText('Hard')
  await page.getByRole('button', {name: 'Close', exact: true}).click()
  await expect(page.locator('[data-typero-overlay]')).toHaveCount(0)
  await page.getByRole('radio', {name: 'Snippet', exact: true}).click()
  await page.waitForFunction(() => window.eval('st?.mode === "snippet"'))
  const currentCodeChar = page.locator('#code .ch.cur')
  await expect(currentCodeChar).toBeVisible()
  const code = page.getByRole('region', {name: 'Code to type'})
  await code.focus()
  await expect(code).toBeFocused()
  await page.keyboard.press(await currentCodeChar.textContent() === '9' ? 'Digit8' : 'Digit9')
  await expect(page.locator('.editor .ch.bad').first()).toHaveCSS('color', 'rgb(217, 72, 98)')
  await expect(page.locator('.editor .ch.bad').first()).toHaveCSS('text-shadow', 'none')
  await expect(code).toHaveCSS('outline-color', 'rgb(100, 98, 96)')
  await page.waitForTimeout(1050)
  const snippetText = await page.evaluate(() => String(window.eval('st.text.slice(st.pos)')))
  await humanType(page, snippetText)
  await expect(page.locator('#results')).toBeVisible()
  await page.locator('#results').getByRole('link', {name: 'Analytics & Heatmap'}).click()
  await expect(page).toHaveURL(/\/progress$/)
  await expect(page.getByRole('heading', {name: 'Keyboard heatmap'})).toBeVisible()
  await expect(page.locator('#typero-analytics svg')).toBeVisible()
  await expect(page.locator('#typero-analytics output')).toContainText('net WPM')
  await shot(page, info, '06_progress_analytics')
  await page.getByRole('button', {name: 'Preview PNG'}).click()
  const share = page.getByRole('dialog', {name: 'Share result card'})
  await expect(share).toBeVisible()
  const download = page.waitForEvent('download')
  await share.getByRole('button', {name: 'Download PNG'}).click()
  expect((await download).suggestedFilename()).toBe('typero-result.png')
  await share.getByRole('button', {name:'Close', exact:true}).click()
  await expect(share).toBeHidden()
  await page.getByRole('radio', {name:'Obsidian'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('#typero-analytics svg path[stroke-width="2"]')).toHaveCSS('stroke', 'rgb(250, 36, 60)')
  await shot(page, info, '10_progress_crimson')
  await page.getByRole('button', {name:'Preview PNG'}).click()
  const darkCard = page.getByRole('dialog', {name:'Share result card'})
  await expect(darkCard).toBeVisible()
  await expect.poll(() => darkCard.locator('.share-preview canvas').evaluate((canvas: HTMLCanvasElement) => {
    const [r, g, b] = canvas.getContext('2d')!.getImageData(28, 28, 1, 1).data
    return r > b && b > g
  })).toBe(true)
  await shot(page, info, '11_crimson_share_card')
  expect(errors).toEqual([])
})

test('course progress and the original WebGL hands in both themes', async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(name => localStorage.setItem('typero.username', name), username)
  await page.setViewportSize({width: 1920, height: 1080})
  await page.goto('/hand-gesture.html')
  await expect(page.getByRole('button', {name: /^Start unit 1,/})).toBeVisible()
  await expect(page.getByRole('button', {name: /^Locked/})).toHaveCount(0)
  await expect(page.locator('.course-features > section')).toHaveCount(3)
  await expect(page.getByRole('heading', {name: 'Free Code Practice'})).toHaveCount(0)
  expect(await page.evaluate(() => window.TyperoCurriculum.flatMap(a => a.units).reduce((n, unit) => n + unit.tasks.length, 0))).toBe(435)
  await shot(page, info, '03_learn_course_dark')

  await expect(page.getByRole('heading', {name: 'Hand Gesture Course'})).toHaveClass(/sr-only/)
  await expect(page.getByText('Jump to a key')).toHaveCount(0)

  // Open unit access on fresh profile: switch to last achievement tab & verify every unit is playable
  await page.getByRole('radio', {name: 'Coding Symbols & Developer Syntax'}).click()
  await expect(page.getByRole('button', {name: /^Start unit 8,/})).toBeEnabled()
  await page.getByRole('radio', {name: 'English Letters Mastery'}).click()

  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await shot(page, info, '04_learn_course_light')

  await page.getByRole('button', {name: 'Start unit 5, G & H · Center reach'}).click()
  await expect(page.locator('#hands canvas')).toBeVisible()
  await expect(page.locator('#lesson .current')).toBeVisible()
  await expect(page.locator('#course-task-heading')).toContainText('Unit 5 · Task 1 of 15')
  await expect(page.locator('.course-task-strip')).toHaveCount(0)

  // Verify single-screen fit on 1920x1080 and bold centered typography (36px-52px)
  const layoutStats = await page.evaluate(() => {
    const lesson = document.getElementById('lesson')!
    const style = getComputedStyle(lesson)
    const rect = lesson.getBoundingClientRect()
    return {
      fitsViewportHeight: document.documentElement.scrollHeight <= window.innerHeight + 2,
      fontSize: parseFloat(style.fontSize),
      fontWeight: style.fontWeight,
      minH: rect.height,
    }
  })
  expect(layoutStats.fitsViewportHeight).toBe(true)
  expect(layoutStats.fontSize).toBeGreaterThanOrEqual(36)
  expect(layoutStats.fontSize).toBeLessThanOrEqual(52)
  expect(layoutStats.fontWeight).toBe('700')
  expect(layoutStats.minH).toBeGreaterThanOrEqual(148)

  for (const theme of ['Obsidian', 'Aveno']) {
    await page.getByRole('radio', {name: theme}).click()
    await expect(page.locator('html[data-sweep]')).toHaveCount(0)
    for (const [width, height] of [[1366, 768], [1920, 1080]]) {
      await page.setViewportSize({width, height})
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBe(height)
      const hands = (await page.locator('#hands canvas').boundingBox())!
      const prompt = (await page.locator('.lesson-panel').boundingBox())!
      expect(hands.y).toBeGreaterThan(0)
      expect(hands.y + hands.height).toBeLessThanOrEqual(height)
      expect(prompt.width).toBeGreaterThanOrEqual(1200)
      if (width === 1366) await shot(page, info, `learn_1366_${theme}`)
    }
  }

  // Verify wrong key sets .miss micro-shake without leaving active character, then Skip -> does not mark task complete
  await page.locator('#lesson').focus()
  await page.keyboard.press('~')
  await expect(page.locator('#lesson .current.miss')).toHaveCount(1)
  await shot(page, info, '04b_learn_lesson_light')

  await page.getByRole('button', {name: 'Skip Task →'}).click()
  await expect(page.locator('#course-task-heading')).toContainText('Unit 5 · Task 2 of 15')
  expect(await page.evaluate(() => window.TyperoProgress.read('typero.course.v1', {})['a1u5']?.completed ?? 0)).toBe(0)

  // Verify mid-session Unit / Task switcher jumps anywhere
  await page.getByRole('button', {name: /Unit 5 · Task 2\/15/}).click()
  const switcher = page.getByRole('dialog', {name: 'Jump to unit or task'})
  await expect(switcher).toBeVisible()
  await switcher.getByRole('tab', {name: 'Coding Symbols & Developer Syntax'}).click()
  await switcher.getByRole('option', {name: /Unit 1 · Parentheses & underscores/}).click()
  await switcher.getByRole('button', {name: /#3\s+Build the anchor/}).click()
  await expect(switcher).toBeHidden()
  await expect(page.locator('#course-task-heading')).toContainText('Achievement 3 · Unit 1 · Task 3 of 15')

  await page.getByRole('radio', {name: 'Obsidian'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await enter(page, 'TyperoCurriculum[2].units[0].tasks[2].text.slice(0, 6)')
  await expect(page.locator('#lesson-progress-fill')).toHaveCSS('width', /[1-9]/)
  await shot(page, info, '03b_learn_lesson_dark')

  // Return to roadmap and verify Unit 1 completion progression still works normally
  await page.getByRole('button', {name: '← Course roadmap'}).click()
  await page.getByRole('radio', {name: 'English Letters Mastery'}).click()
  await page.getByRole('button', {name: 'Start unit 1, F & J · Home anchors'}).click()
  await enter(page, 'TyperoCurriculum[0].units[0].tasks[0].text')
  const result = page.getByRole('dialog', {name: 'Task Complete Analysis'})
  await expect(result.getByRole('img', {name: '3 of 3 stars'})).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.locator('#course-task-heading')).toContainText('Task 2 of 15')
  expect(await page.evaluate(() => window.TyperoProgress.read('typero.course.v1', {})['a1u1'].completed)).toBe(1)

  await page.getByRole('switch', {name: 'Hands'}).click()
  await expect(page.locator('#hands canvas')).toBeHidden()
  await page.getByRole('switch', {name: 'Hands'}).click()
  await expect(page.locator('#hands canvas')).toBeVisible()
  await page.getByRole('switch', {name: 'Zones'}).click()
  await expect(page.locator('#practice-view')).toHaveClass(/without-zones/)
  await page.getByRole('switch', {name: 'Zones'}).click()
  await expect(page.locator('#practice-view')).not.toHaveClass(/without-zones/)
  await page.getByRole('radio', {name: 'Glass', exact: true}).click()
  await expect(page.locator('#toggleStyle')).toHaveAttribute('data-style', 'glass')
  await page.setViewportSize({width: 375, height: 812})
  expect(await fit(page)).toBe(true)
  await shot(page, info, '08_mobile_hand_lab')
  expect(errors).toEqual([])
})

test('Aveno course records skipped tasks, retries and all star ratings independently', async ({page}, info) => {
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.addInitScript(name => {
    localStorage.setItem('typero.username', name)
    localStorage.setItem('typero-theme', 'light')
  }, username)
  await page.goto('/learn')
  await page.getByRole('button', {name: /^Start unit 1,/}).click()
  const heading = page.locator('#course-task-heading')
  await page.getByRole('button', {name: 'Skip Task →'}).click()
  await expect(heading).toContainText('Unit 1 · Task 2 of 15')
  await page.getByRole('button', {name: 'Skip Unit ⏭'}).click()
  await expect(heading).toContainText('Unit 2 · Task 1 of 15')
  const switcher = page.getByRole('dialog', {name: 'Jump to unit or task'})
  const lastTask = switcher.getByRole('button', {name: /^#15\s/})
  await page.getByRole('button', {name: /Unit 2 · Task 1\/15/}).click()
  await lastTask.click()
  await expect(heading).toContainText('Unit 2 · Task 15 of 15')

  const taskText = 'TyperoCurriculum[0].units[1].tasks[14].text'
  const task = page.getByRole('dialog', {name: 'Task Complete Analysis'})
  await enter(page, `'~'.repeat(Math.ceil(${taskText}.length / 4)) + ${taskText}`)
  await expect(task.getByRole('img', {name: '1 of 3 stars'})).toBeVisible()
  await expect(task.getByText('Good start!')).toBeVisible()
  await expect(task.locator('dl dd')).toHaveText([/\d+ WPM/, /\d+%/, /\d+:\d{2}/])
  await shot(page, info, '19_learn_task_aveno')
  await page.keyboard.press('Enter')
  const summary = page.getByRole('dialog', {name: 'Unit Analysis', exact: true})
  await expect(summary).toContainText('1 of 15 tasks complete')
  await expect(summary).toContainText('1 / 45 stars earned')
  await expect(summary.locator('.course-confetti')).toBeHidden()
  await summary.getByRole('button', {name: 'Task 15, 1 of 3 stars'}).click()
  await expect(summary).toBeHidden()
  await enter(page, `'~'.repeat(Math.ceil(${taskText}.length * .075)) + ${taskText}`)
  await expect(task.getByRole('img', {name: '2 of 3 stars'})).toBeVisible()
  await expect(task.getByText('New task best')).toBeVisible()
  await task.getByRole('button', {name: 'Redo', exact: true}).click()
  await expect(task).toBeHidden()
  await expect(heading).toContainText('Unit 2 · Task 15 of 15')
  await enter(page, taskText)
  await expect(task.getByRole('img', {name: '3 of 3 stars'})).toBeVisible()
  await task.getByRole('button', {name: 'Continue'}).click()
  await expect(summary).toContainText('3 / 45 stars earned')
  await expect(summary.getByRole('button', {name: 'Task 1, Incomplete', exact: true})).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(heading).toContainText('Unit 3 · Task 1 of 15')
  await page.getByRole('button', {name: /Unit 3 · Task 1\/15/}).click()
  await lastTask.click()
  await page.getByRole('button', {name: 'Skip Task →'}).click()
  await expect(heading).toContainText('Unit 4 · Task 1 of 15')
  expect(await page.evaluate(() => {
    const saved = window.TyperoProgress.read('typero.course.v1', {})
    return { skipped: [saved.a1u1 ?? null, saved.a1u3 ?? null], count: saved.a1u2.completed, stars: saved.a1u2.attempts.map(a => a.stars) }
  })).toEqual({ skipped: [null, null], count: 1, stars: [3, 2, 1] })

  await page.reload()
  await page.getByRole('button', {name: /^Continue unit 2,/}).click()
  await expect(heading).toContainText('Unit 2 · Task 1 of 15')
  await page.getByRole('button', {name: /Unit 2 · Task 1\/15/}).click()
  await expect(lastTask).toContainText('Done')
})

test('Obsidian course completes a unit by filling the last unfinished task', async ({page}, info) => {
  await page.addInitScript(name => {
    localStorage.setItem('typero.username', name)
    const attempts = Array.from({length: 14}, (_, index) => ({
      id: `legacy-task-${index + 1}`, task: index + 1, wpm: 30, accuracy: 100, ms: 25_000,
    }))
    localStorage.setItem('typero.course.v1', JSON.stringify({a1u1: {completed: 15, attempts}}))
  }, username)
  await page.goto('/learn')
  await page.getByRole('button', {name: /^Continue unit 1,/}).click()
  await expect(page.locator('#course-task-heading')).toContainText('Unit 1 · Task 1 of 15')
  await enter(page, 'TyperoCurriculum[0].units[0].tasks[0].text')
  const task = page.getByRole('dialog', {name: 'Task Complete Analysis'})
  await expect(task.getByRole('img', {name: '3 of 3 stars'})).toBeVisible()
  await expect(task.locator('[data-pop]').nth(2)).toHaveCSS('animation-delay', '0.24s')
  await page.keyboard.press('Enter')
  const summary = page.getByRole('dialog', {name: 'Unit Complete Analysis'})
  await expect(summary).toContainText('You finished Unit 1')
  await expect(summary).toContainText('45 / 45 stars earned')
  expect(await summary.locator('.course-task-strip').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const attempt = await page.evaluate(() => window.TyperoProgress.read('typero.course.v1', {}).a1u1.attempts[0])
  const seconds = Math.round((350_000 + attempt.ms) / 1000)
  await expect(summary.locator('dl dd')).toHaveText([
    `${Math.round((420 + attempt.wpm) / 15)} WPM`, '100%', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
  ])
  await shot(page, info, '20_learn_unit_obsidian', 'allow')
  await summary.getByRole('button', {name: '« Back to Roadmap'}).click()
  await expect(page.getByRole('button', {name: /^Review unit 1,/})).toBeFocused()
  await expect(page).toHaveURL(/\/learn$/)
})

test('typing settings persist and keep the caret aligned at larger sizes', async ({page}, info) => {
  await page.addInitScript(name => localStorage.setItem('typero.username', name), username)
  await page.goto('/')
  const stream = page.getByRole('region', {name: /Word stream/})
  const board = page.getByRole('group', {name: 'On-screen keyboard'})
  await expect(board.locator('.monkey-key-row')).toHaveCount(5)
  await expect(board).toHaveCSS('border-top-width', '0px')
  await expect(board.locator('[data-key="f"]')).toHaveCSS('border-top-width', '0px')

  const settings = page.getByRole('button', {name: 'Typing settings'})
  await settings.click()
  const dialog = page.getByRole('dialog', {name: 'Typing Settings'})
  await dialog.getByRole('radio', {name: 'Esc', exact: true}).click()
  await dialog.getByRole('slider', {name: 'Word font size'}).press('End')
  await dialog.getByRole('slider', {name: 'Keyboard size'}).press('End')
  await expect(dialog.getByText('56px', {exact: true})).toBeVisible()
  await expect(dialog.getByText('130%', {exact: true})).toBeVisible()
  await expect(page.locator('.monkey-words-inner')).toHaveCSS('font-size', '56px')
  await shot(page, info, '14_typing_settings_dark')
  await dialog.getByRole('button', {name: 'Close', exact: true}).click()

  const firstWord = page.locator('.monkey-word').first()
  await expect(firstWord).not.toBeEmpty()
  const expected = (await firstWord.textContent())!
  await stream.focus()
  await humanType(page, expected[0])
  await expect(firstWord.locator('.is-correct')).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(firstWord.locator('.is-correct')).toHaveCSS('text-shadow', /255, 255, 255/)
  await expect.poll(async () => {
    const glyph = await firstWord.locator('[data-char]').nth(expected.length > 1 ? 1 : 0).boundingBox()
    const caret = await page.locator('.monkey-caret').boundingBox()
    const expectedX = glyph!.x + (expected.length === 1 ? glyph!.width : 0)
    return Math.abs(expectedX - caret!.x) + Math.abs(glyph!.y - caret!.y)
  }).toBeLessThan(3)
  await page.keyboard.type('~')
  const darkTypo = firstWord.locator(':is(.is-incorrect, .is-extra)')
  await expect(darkTypo).toHaveCSS('color', expected.length > 1 ? 'rgb(247, 118, 142)' : 'rgb(219, 75, 75)')
  await expect(darkTypo).toHaveCSS('text-shadow', /219, 75, 75/)
  await page.keyboard.press('Backspace')
  await humanType(page, expected.slice(1) + '~')
  await expect(firstWord.locator('.is-extra')).toHaveCSS('color', 'rgb(219, 75, 75)')
  await expect(firstWord.locator('.is-extra')).toHaveCSS('text-shadow', /219, 75, 75, 0\.8\)/)
  await page.keyboard.press('Space')
  await expect(firstWord).toHaveClass(/has-error/)
  const underline = await firstWord.evaluate(el => getComputedStyle(el, '::after').borderBottomWidth)
  expect(underline).toBe('2px')
  await expect(stream).toHaveCSS('outline-style', 'none')
  await expect(stream).toHaveCSS('border-top-width', '0px')
  await shot(page, info, '18_type_extra_underline_obsidian')
  await page.keyboard.press('Escape')
  await expect(firstWord.locator('.is-correct')).toHaveCount(0)

  await settings.click()
  await dialog.getByRole('radiogroup', {name: 'Quick restart shortcut'}).getByRole('radio', {name: 'Custom', exact: true}).click()
  await dialog.getByRole('button', {name: 'Record custom shortcut'}).click()
  await page.keyboard.press('Control+K')
  await expect(dialog.getByText('Press Ctrl + K to restart.', {exact: true})).toBeVisible()
  await dialog.getByRole('button', {name: 'Close', exact: true}).click()
  await expect(page.getByRole('button', {name: 'Restart test (Ctrl + K)'})).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', {name: 'Restart test (Ctrl + K)'})).toBeVisible()
  await expect(page.locator('.monkey-words-inner')).toHaveCSS('font-size', '56px')
  expect((await board.boundingBox())!.width).toBeCloseTo(871, 0)
  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(firstWord).not.toBeEmpty()
  await stream.focus()
  const lightWord = (await firstWord.textContent())!
  await humanType(page, lightWord[0] + '~')
  await expect(firstWord.locator('.is-correct').first()).toHaveCSS('color', 'rgb(24, 24, 27)')
  await expect(firstWord.locator('.is-correct').first()).toHaveCSS('text-shadow', /24, 24, 27/)
  const lightTypo = firstWord.locator(':is(.is-incorrect, .is-extra)')
  await expect(lightTypo).toHaveCSS('color', lightWord.length > 1 ? 'rgb(217, 72, 98)' : 'rgb(184, 50, 75)')
  await expect(lightTypo).toHaveCSS('text-shadow', 'none')
  await page.keyboard.press('Backspace')
  await humanType(page, lightWord.slice(1) + '~')
  await expect(firstWord.locator('.is-extra')).toHaveCSS('color', 'rgb(184, 50, 75)')
  await expect(firstWord.locator('.is-extra')).toHaveCSS('text-shadow', 'none')
  await shot(page, info, '15_typing_glow_light')
  await page.keyboard.press('Control+K')
  await expect(firstWord.locator('.is-correct')).toHaveCount(0)
  await page.setViewportSize({width: 390, height: 844})
  expect(await fit(page)).toBe(true)
  const boardBox = await board.boundingBox()
  expect(boardBox!.x + boardBox!.width).toBeLessThanOrEqual(390)
  await settings.click()
  await dialog.getByRole('slider', {name: 'Keyboard size'}).press('Home')
  await expect(dialog.getByText('70%', {exact: true})).toBeVisible()
  await expect.poll(async () => (await board.boundingBox())!.width).toBeLessThan(boardBox!.width)
})

test('Type commands, lazy English lists, and live input and audio settings', async ({page}, info) => {
  await page.addInitScript(name => {
    localStorage.setItem('typero.username', name)
    const createOscillator = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      const root = document.documentElement
      root.dataset.qaOscillators = String(Number(root.dataset.qaOscillators ?? 0) + 1)
      return createOscillator.call(this)
    }
  }, username)
  const requests: string[] = []
  const errors: string[] = []
  page.on('request', request => {
    if (request.url().endsWith('/english_450k.json')) requests.push(request.url())
  })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const wordList = page.getByRole('dialog', {name: 'Word List'})
  await page.getByRole('button', {name: /Select word list/}).click()
  await expect(wordList.locator('[role="option"] strong')).toHaveText([
    'english', 'english 1k', 'english 5k', 'english 10k', 'english 25k', 'english 450k',
    'english commonly misspelled', 'english contractions', 'english doubleletter', 'english shakespearean',
    'english old', 'english medical', 'english legal',
  ])
  expect(requests).toHaveLength(0)
  const languageSearch = wordList.getByRole('combobox')
  await languageSearch.fill('450k')
  await languageSearch.press('Enter')
  await expect(page.getByRole('button', {name: /Select word list: english 450k/})).toBeVisible()
  const firstWord = page.locator('.monkey-word').first()
  await expect(firstWord).not.toBeEmpty()
  await expect(wordList).toBeHidden()

  const palette = page.getByRole('dialog', {name: 'Command palette'})
  const commands = palette.getByRole('combobox', {name: 'Search commands'})
  const stream = page.getByRole('region', {name: /Word stream/})
  async function searchCommand(query: string) {
    await page.keyboard.press('Escape')
    await expect(commands).toBeFocused()
    await commands.fill(query)
  }
  await searchCommand('language')
  await commands.press('Enter')
  await expect(palette.getByRole('option')).toHaveCount(13)
  await commands.fill('english doubleletter')
  await commands.press('Enter')
  await expect(page.getByRole('button', {name: /Select word list: english doubleletter/})).toBeVisible()
  await expect(firstWord).not.toBeEmpty()
  await searchCommand('english 450k')
  await commands.press('Enter')
  await expect(page.getByRole('button', {name: /Select word list: english 450k/})).toBeVisible()
  await expect(firstWord).not.toBeEmpty()
  expect(requests).toHaveLength(1)

  await searchCommand('tp md')
  await commands.press('Enter')
  await commands.press('ArrowDown')
  await expect(palette.getByRole('option', {name: 'Letter'})).toHaveAttribute('aria-selected', 'true')
  await commands.press('Enter')
  await expect(palette).toBeHidden()
  await expect(stream).toBeFocused()
  await expect(stream).toHaveAttribute('data-tape', 'letter')
  await searchCommand('caret style')
  await commands.press('Enter')
  await commands.fill('outline')
  await commands.press('Enter')
  await expect(stream).toHaveAttribute('data-caret', 'outline')
  await searchCommand('stop on error')
  await commands.press('Enter')
  await commands.fill('letter')
  await commands.press('Enter')

  const settings = page.getByRole('button', {name: 'Typing settings'})
  const dialog = page.getByRole('dialog', {name: 'Typing Settings'})
  const search = dialog.getByRole('searchbox', {name: 'Search settings'})
  await expect(stream).toBeFocused()
  await searchCommand('typing settings')
  await commands.press('Enter')
  await expect(search).toBeFocused()
  await expect(dialog).toHaveCSS('width', '1160px')
  await expect(dialog).toHaveCSS('height', '774px')
  await shot(page, info, 'type_settings_obsidian')
  await dialog.getByRole('radio', {name: 'Sound', exact: true}).click()
  await dialog.getByRole('radio', {name: 'Beep', exact: true}).click()
  await dialog.getByRole('radio', {name: 'Soft', exact: true}).click()
  await search.fill('blind mode')
  await dialog.getByRole('switch', {name: 'Blind mode', exact: true}).click()
  await dialog.getByRole('button', {name: 'Close', exact: true}).click()
  await expect(dialog).toBeHidden()
  await expect(stream).toBeFocused()
  const target = (await firstWord.textContent())![0]
  await page.keyboard.press('~')
  await expect(firstWord.locator('.is-incorrect')).toHaveCount(0)
  await page.keyboard.type(target)
  await expect(firstWord.locator('.is-correct')).toHaveText(target)
  await expect(page.locator('html')).toHaveAttribute('data-qa-oscillators', '2')

  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('html[data-sweep]')).toHaveCount(0)
  await settings.click()
  await shot(page, info, 'type_settings_aveno')
  await search.fill('quick restart')
  await dialog.getByRole('radio', {name: 'Esc', exact: true}).click()
  await expect(dialog).toContainText('Ctrl + Shift + P opens the command palette.')
  await dialog.getByRole('button', {name: 'Close', exact: true}).click()
  await expect(dialog).toBeHidden()
  await expect(stream).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(firstWord.locator('.is-correct')).toHaveCount(0)
  await expect(palette).toBeHidden()
  await page.keyboard.press('Control+Shift+P')
  await expect(commands).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(stream).toBeFocused()
  await page.reload()
  await expect(stream).toHaveAttribute('data-tape', 'letter')
  await expect(stream).toHaveAttribute('data-caret', 'outline')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('typero.monkey.settings')!))
  expect(saved).toMatchObject({restart: 'esc', stopOnError: 'letter', blindMode: true, soundOnClick: 'beep', soundOnError: 'soft', language: 'english_450k'})
  await settings.click()
  await dialog.getByRole('radio', {name: 'Reset', exact: true}).click()
  await dialog.getByRole('button', {name: 'Reset All Settings', exact: true}).click()
  await dialog.getByRole('button', {name: 'Reset settings', exact: true}).click()
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('typero.monkey.settings')!).language)).toBe('english')
  expect(errors).toEqual([])
})

test('normal race accepts input at Go and recovers from the first typo', async ({page}, info) => {
  await page.addInitScript(name => localStorage.setItem('typero.username', name), username)
  await page.goto('/race')
  await page.getByRole('button', {name: 'Start Race', exact: true}).click()
  const input = page.locator('#race-input')
  const passage = page.locator('#race-passage')
  await expect(input).toBeEnabled({timeout: 16_000})
  await expect(input).toBeFocused()
  const text = (await passage.textContent())!
  expect(text[0]).toMatch(/[A-Z]/)
  const frame = page.locator('.race-passage-frame')
  const focusOutline = await frame.evaluate(el => getComputedStyle(el).outlineColor)

  await page.keyboard.press('Digit9')
  await page.keyboard.press('Digit9')
  await expect(input).toHaveValue('9')
  const typo = passage.locator('.is-bad')
  await expect(typo).toHaveCSS('color', 'rgb(247, 118, 142)')
  await expect(typo).toHaveCSS('animation-name', 'typero-error-glow')
  await expect(typo).toHaveCSS('animation-duration', '5s')
  await typo.evaluate(async el => {
    const glow = el.getAnimations()[0]
    glow.pause()
    await glow.ready
    glow.currentTime = 2500
  })
  await expect(typo).toHaveCSS('text-shadow', /255, 122, 147/)
  await expect(frame).toHaveCSS('outline-color', focusOutline)
  await expect(page.locator('#race-wpm')).toHaveText('0')
  await expect(page.locator('#race-accuracy')).toHaveText('0%')
  await shot(page, info, '16_race_initial_typo_obsidian', 'allow')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await expect(typo).toHaveCSS('animation-name', 'none')
  await expect(typo).toHaveCSS('text-shadow', /219, 75, 75, 0\.85\)/)

  await page.keyboard.type(text[0])
  await expect(input).toHaveValue(text[0])
  await expect(passage.locator('.is-ok')).toHaveCount(1)
  await expect(passage.locator('.is-bad')).toHaveCount(0)
  await expect(page.locator('#race-accuracy')).toHaveText('33%')

  const firstSpace = text.indexOf(' ')
  await page.keyboard.type(text.slice(1, firstSpace))
  await page.keyboard.type('x')
  const extra = passage.locator('[data-extra-letter="x"]')
  await expect(extra).toHaveCSS('color', 'rgb(219, 75, 75)')
  await expect(extra).toHaveCSS('text-shadow', /219, 75, 75, 0\.8\)/)
  await expect(input).toHaveValue(text.slice(0, firstSpace) + 'x')
  await input.evaluate(el => el.blur())
  const scroll = await page.evaluate(() => scrollY)
  await page.keyboard.press('Space')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue(text.slice(0, firstSpace + 1))
  await expect(extra).toHaveCount(0)
  expect(await page.evaluate(() => scrollY)).toBe(scroll)

  await page.getByRole('button', {name: 'Garage', exact: true}).click()
  const garage = page.getByRole('dialog', {name: 'Garage', exact: true})
  await expect(garage).toBeVisible()
  await page.keyboard.press('Digit9')
  await expect(input).toHaveValue(text.slice(0, firstSpace + 1))
  await garage.getByRole('button', {name: 'Close', exact: true}).click()
  await expect(garage).toBeHidden()
  await passage.click()
  await expect(input).toBeFocused()
  await page.keyboard.type(text.slice(firstSpace + 1, firstSpace + 16))
  await expect(page.locator('#race-wpm')).not.toHaveText('0')
  await expect(page.locator('#race-progress')).not.toHaveText('0%')
  await expect(page.locator('#race-position')).toHaveText(/(?:st|nd|rd|th) \/ 5/)
  await expect(page.locator('#race-zone-badge')).toHaveText(/Zone: (?:\d+-\d+|270\+) WPM/)
  await expect(page.locator('.lane-motion').first()).toHaveCSS('transition-property', 'none')
  await expect.poll(() => page.locator('.race-lane').first().locator('.lane-motion').evaluate(el =>
    parseFloat((el as HTMLElement).style.getPropertyValue('--position')))).toBeGreaterThan(0)
})

test('Aveno race shows a distinct extra letter at a word boundary', async ({page}, info) => {
  await page.addInitScript(name => {
    localStorage.setItem('typero.username', name)
    localStorage.setItem('typero-theme', 'light')
  }, username)
  await page.goto('/race')
  await page.getByRole('button', {name: 'Start Race', exact: true}).click()
  const input = page.locator('#race-input')
  const passage = page.locator('#race-passage')
  await expect(input).toBeFocused({timeout: 16_000})
  const firstWord = (await passage.textContent())!.split(' ')[0]
  await page.keyboard.type(firstWord + 'x')
  const extra = passage.locator('[data-extra-letter="x"]')
  await expect(extra).toHaveCSS('color', 'rgb(184, 50, 75)')
  await expect(extra).toHaveCSS('text-shadow', 'none')
  await expect(extra).toHaveCSS('animation-name', 'none')
  await expect(page.locator('#race-help')).toContainText('Space or Backspace')
  await shot(page, info, '17_race_extra_letter_aveno', 'allow')
  await page.keyboard.press('Backspace')
  await expect(extra).toHaveCount(0)
  await expect(input).toHaveValue(firstWord)
  await page.keyboard.press('Space')
  await expect(input).toHaveValue(firstWord + ' ')
})

test('private race invitation, synced passage, Lethal crash, and Garage', async ({context, page}, info) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  context.on('page', p => p.on('pageerror', error => errors.push(error.message)))
  page.on('pageerror', error => errors.push(error.message))
  await context.addInitScript(name => {
    if (location.protocol === 'http:' || location.protocol === 'https:') localStorage.setItem('typero.username', name)
  }, username)
  await page.goto('/race')
  await expect(page.locator('.topbar')).toBeVisible()
  await expect(page.locator('.workspace-rail')).toHaveCount(0)
  await expect(page.locator('.race-lobby-wrap')).toBeVisible()
  await expect(page.locator('.race-track-wrap')).toBeHidden()
  await expect(page.locator('#race-track .race-lane')).toHaveCount(5)
  await expect(page.locator('body')).toHaveAttribute('data-race-phase', 'idle')
  await page.getByRole('switch', {name: 'Lethal mode'}).click()
  await expect(page.locator('body')).toHaveAttribute('data-lethal', 'true')
  await shot(page, info, '05_race_vs_dark')
  await page.getByRole('button', {name: 'Create Private Track'}).click()
  await expect(page).toHaveURL(/room=[A-Z]{4}$/)
  const invite = new URL(page.url())
  const opponent = await context.newPage()
  await opponent.goto('/race')
  await opponent.getByRole('button', {name: 'Join Room', exact: true}).click()
  const room = opponent.getByRole('dialog', {name: 'Join a private track'})
  await room.getByLabel('Room code').fill(invite.searchParams.get('room')!)
  await room.getByRole('button', {name: 'Join Room', exact: true}).click()
  await expect(opponent).toHaveURL(invite.href)
  await expect(opponent.locator('[data-typero-overlay]')).toHaveCount(0)
  await expect(opponent.locator('body')).toHaveAttribute('data-lethal', 'true')
  const starts = [page, opponent].map(tab => tab.getByRole('button', {name: 'Start Race', exact: true}))
  await Promise.all(starts.map(button => expect(button).toBeEnabled()))
  await Promise.all(starts.map(button => button.dispatchEvent('click')))
  await expect(page.locator('.race-lobby-wrap')).toBeHidden()
  await expect(page.locator('.race-track-wrap')).toBeVisible()
  await expect(page.locator('#race-input')).toBeEnabled({timeout: 16_000})
  await expect(page.locator('#race-input')).toBeFocused()
  await expect(opponent.locator('#race-input')).toBeEnabled({timeout: 16_000})
  const trackBox = await page.locator('#race-track').boundingBox()
  const typingBox = await page.locator('.race-typing').boundingBox()
  const topbarBox = await page.locator('.topbar').boundingBox()
  expect(topbarBox!.height).toBeLessThanOrEqual(62)
  expect(trackBox!.width).toBeGreaterThanOrEqual(700)
  expect(trackBox!.y + trackBox!.height).toBeLessThanOrEqual(typingBox!.y + 2)
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true)
  await expect(page.locator('#race-zone-badge')).toHaveText('Zone: 36-40 WPM')
  await expect(page.locator('.lane-car svg')).toHaveCount(5)
  for (let i = 0; i < 5; i++) {
    const carSvg = page.locator('.lane-car svg').nth(i)
    await expect(carSvg).toBeVisible()
    const box = await carSvg.boundingBox()
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(50)
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(16)
    expect(await carSvg.evaluate(el => el.namespaceURI)).toBe('http://www.w3.org/2000/svg')
  }
  await expect(page.locator('.car-wheel')).toHaveCount(10)
  await expect(page.locator('.race-caret')).toHaveClass(/is-active/)
  const passage = await page.locator('#race-passage').textContent()
  expect(await opponent.locator('#race-passage').textContent()).toBe(passage)
  await opponent.locator('#race-passage').click()
  await expect(opponent.locator('#race-input')).toBeFocused()
  await opponent.keyboard.type('~')
  await expect(opponent.getByRole('dialog', {name: 'Race ended'})).toContainText(/crashed/i)
  await page.locator('#race-passage').click()
  await expect(page.locator('#race-input')).toBeFocused()
  await humanType(page, passage!.slice(0, Math.max(24, Math.floor(passage!.length * 0.45))))
  await expect(page.locator('.race-passage .is-ok').first()).toHaveCSS('text-shadow', /255, 255, 255/)
  const playerWheel = page.locator('.race-lane').first().locator('.car-wheel').first()
  await expect.poll(() => playerWheel.evaluate(el => el.getAnimations()[0]?.playState)).toBe('running')
  await expect(page.locator('.race-passage .is-word').first()).toBeVisible()
  await shot(page, info, '12_race_track_dark', 'allow')
  await humanType(page, passage!.slice(Math.max(24, Math.floor(passage!.length * 0.45))))
  await expect(page.locator('#race-podium')).toBeVisible()
  await expect.poll(() => playerWheel.evaluate(el => el.getAnimations()[0]?.playState)).toBe('paused')
  await page.getByRole('button', {name: 'Back to Setup'}).click()
  await expect(page.locator('.race-lobby-wrap')).toBeVisible()
  await expect(page.locator('.race-track-wrap')).toBeHidden()
  await page.getByRole('button', {name: 'Garage & Skins'}).click()
  const garage = page.getByRole('dialog', {name: 'Garage', exact: true})
  await expect(garage.getByRole('button', {name: /Crimson Carbon/}).locator('.car-wheel')).toHaveCount(2)
  await garage.getByRole('button', {name: /Crimson Carbon/}).click()
  await expect(garage.getByRole('button', {name: /Crimson Carbon/})).toHaveAttribute('aria-pressed', 'true')
  await garage.getByRole('button', {name: 'Close', exact: true}).click()
  await expect(garage).toBeHidden()
  await opponent.close()
  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('radio', {name: 'Code', exact: true}).click()
  await expect(page.getByRole('radiogroup', {name: 'Code language'})).toBeVisible()
  await page.getByRole('switch', {name: 'Lethal mode'}).click()
  await expect(page.locator('body')).toHaveAttribute('data-lethal', 'false')
  await page.emulateMedia({reducedMotion: 'reduce'})
  await page.setViewportSize({width: 1280, height: 720})
  await page.getByRole('button', {name: 'Start Race', exact: true}).dispatchEvent('click')
  await expect(page.locator('#race-input')).toBeEnabled({timeout: 16_000})
  await expect(page.locator('#race-input')).toHaveCSS('opacity', '0')
  await expect(page.locator('.race-card-footer')).toBeInViewport({ratio: 1})
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true)
  const lightPassage = await page.locator('#race-passage').textContent()
  const newline = lightPassage!.indexOf('\n')
  expect(newline).toBeGreaterThan(0)
  const typedPrefix = lightPassage!.slice(0, newline + 1)
  await humanType(page, typedPrefix.slice(0, -1))
  await page.keyboard.press('Enter')
  const frame = page.locator('.race-passage-frame')
  const focusOutline = await frame.evaluate(el => getComputedStyle(el).outlineColor)
  await page.keyboard.type(lightPassage![newline + 1] === '~' ? '^' : '~')
  await expect(page.locator('.race-passage .is-ok').first()).toHaveCSS('text-shadow', /24, 24, 27/)
  await expect(page.locator('.race-passage .is-bad')).toHaveCSS('color', 'rgb(217, 72, 98)')
  await expect(page.locator('.race-passage .is-bad')).toHaveCSS('text-shadow', 'none')
  await expect(frame).toHaveCSS('outline-color', focusOutline)
  await shot(page, info, '13_race_track_light', 'allow')
  await page.keyboard.press('Backspace')
  await expect(page.locator('.race-passage .is-bad')).toHaveCount(0)
  await expect(page.locator('#race-input')).toHaveValue(typedPrefix)
  await humanType(page, lightPassage!.slice(typedPrefix.length, -1))
  const passageScrolls = await page.locator('#race-passage').evaluate(el => el.scrollHeight > el.clientHeight)
  if (passageScrolls) await expect.poll(() => page.locator('#race-passage').evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  await expect.poll(() => playerWheel.evaluate(el => el.getAnimations()[0]?.playState)).toBe('paused')
  expect(await page.evaluate(() => scrollY)).toBe(0)
  const last = lightPassage!.at(-1)!
  await page.keyboard.type(last === '~' ? '^' : '~')
  await expect(page.locator('.race-passage .is-bad')).toHaveCount(1)
  await page.keyboard.type(last)
  await expect(page.locator('#race-podium')).toBeVisible()
  await page.getByRole('button', {name: 'Back to Setup'}).click()
  await expect(page.locator('.race-lobby-wrap')).toBeVisible()
  expect(errors).toEqual([])
})

test('onboarding validation, theme migration, and intact room links', async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => localStorage.setItem('typero.theme', 'paper'))
  await page.goto('/race-vs.html?room=ABCD')
  await expect(page).toHaveURL(/\/welcome\?.*room=ABCD/)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('heading', {name: 'Welcome to Typero.'})).toBeVisible()
  await expect(page.locator('.wordmark')).toHaveText('typero')
  await expect(page.locator('.wordmark img, .wordmark svg')).toHaveCount(0)
  await shot(page, info, '07_username_gate')
  await page.setViewportSize({width:375,height:812})
  await expect.poll(() => fit(page)).toBe(true)
  await shot(page, info, '09_mobile_welcome')
  await page.getByRole('button', {name: 'Enter Typero'}).click()
  const usernameInput = page.getByLabel('Username', {exact:true})
  await expect(usernameInput).toHaveAttribute('aria-invalid', 'true')
  await expect(usernameInput).toHaveCSS('opacity', '1')
  expect(await usernameInput.evaluate(el => el.closest('[data-glass-host]') === null)).toBe(true)
  await usernameInput.click()
  await page.keyboard.type('sid user')
  await expect(usernameInput).toHaveValue('siduser')
  await usernameInput.fill('')
  await usernameInput.type(username)
  await expect(usernameInput).toHaveValue(username)
  await usernameInput.press('Enter')
  await expect(page).toHaveURL(/\/race\?room=ABCD$/)
  await expect(page.locator('#private-status')).toContainText('ABCD')
  expect(await fit(page)).toBe(true)
  await page.goto('/welcome?next=type&edit=1')
  await expect(page.getByRole('heading', {name: 'Change your username.'})).toBeVisible()
  await expect(page.getByRole('button', {name: 'Save username'})).toBeVisible()
  await expect(page.getByRole('button', {name: 'Cancel'})).toBeVisible()
  const editInput = page.getByLabel('Username', {exact:true})
  await editInput.fill('')
  await editInput.type('sid_updated')
  await expect(editInput).toHaveValue('sid_updated')
  await page.getByRole('button', {name: 'Save username'}).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('#typeroUserBadge')).toHaveText('@sid_updated')
  expect(errors).toEqual([])
})

test('optional Supabase sign-in and sync through the React account dialog', async ({context, page, baseURL}) => {
  const writes: unknown[] = []
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await context.addInitScript(({origin, name}) => {
    localStorage.setItem('typero.username', name)
    if (!localStorage.getItem('typero.course.v1')) {
      localStorage.setItem('typero.course.v1', JSON.stringify({
        a1u1: {completed: 1, best: 30, attempts: [{id: 'local-task', task: 0, stars: 3, wpm: 30, accuracy: 100, ms: 1000}]},
      }))
    }
    Object.assign(window, {TYPERO_SUPABASE: {url: origin, anonKey: 'local-fixture-key'}})
  }, {origin: baseURL, name: username})
  await context.route('**/auth/v1/authorize?**', route => {
    const incoming = new URL(route.request().url())
    const redirected = new URL(incoming.searchParams.get('redirect_to')!)
    redirected.searchParams.set('code', incoming.searchParams.get('code_challenge')!)
    return route.fulfill({status:302, headers:{location:redirected.href}})
  })
  await context.route('**/auth/v1/token?**', route => route.fulfill({
    json: {access_token:'fixture-access', refresh_token:'fixture-refresh', expires_in:3600, user:{id:'f277296c-a69d-4095-94be-f8fd80afa2f5'}},
  }))
  await context.route('**/rest/v1/typero_saves**', route => {
    if (route.request().method() === 'GET') return route.fulfill({json:[{state:{
      'typero.course.v1': {
        a1u1: {completed: 1, best: 42, attempts: [{id: 'remote-task', task: 9, stars: 2, wpm: 42, accuracy: 91, ms: 2000}]},
      },
    }}]})
    writes.push(route.request().postDataJSON())
    return route.fulfill({status:201})
  })
  await page.goto('/')
  await page.getByRole('button', {name: 'Account', exact: true}).click()
  await page.getByRole('button', {name: 'Sign in with GitHub'}).click()
  await expect.poll(() => page.evaluate(() => Boolean(sessionStorage.getItem('typero.cloud.session')))).toBe(true)
  await expect.poll(() => writes.length).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.TyperoProgress.read('typero.course.v1', {}).a1u1)).toMatchObject({
    completed: 2,
    attempts: expect.arrayContaining([{id:'local-task', task:0, stars:3, wpm:30, accuracy:100, ms:1000},
      {id:'remote-task', task:9, stars:2, wpm:42, accuracy:91, ms:2000}]),
  })
  await page.getByRole('button', {name: 'Account', exact: true}).click()
  await expect(page.getByRole('button', {name: 'Sync now'})).toBeVisible()
  expect(errors).toEqual([])
})

test('unified /profile analytics dashboard, PBs, heatmap, charts, CSV & theme parity', async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })

  await page.addInitScript(name => {
    const now = Date.now()
    localStorage.setItem('typero.username', name)
    localStorage.setItem('typero.profile.v1', JSON.stringify({name, joinedAt: now - 40 * 86_400_000, updatedAt: now}))
    localStorage.setItem('typero.stats.v1', JSON.stringify({started: 26, joinedAt: now - 40 * 86_400_000}))
    localStorage.setItem('typero.progress.v1', JSON.stringify({
      peak: 104,
      days: ['2026-12-16', '2026-12-17'],
      bestStreak: 4,
      wins: {'RACE1': now - 3600_000},
    }))
    localStorage.setItem('typero.garage.v1', JSON.stringify({car: 'crimson'}))
    localStorage.setItem('typero.course.v1', JSON.stringify({
      a1u1: {
        completed: 2,
        best: 64,
        attempts: [
          {id: 'learn-1', task: 0, wpm: 58, accuracy: 98, ms: 12000, stars: 3, time: now - 3 * 86_400_000},
          {id: 'learn-2', task: 1, wpm: 64, accuracy: 94, ms: 14000, stars: 2, time: now - 2 * 86_400_000},
        ],
      },
    }))
    localStorage.setItem('typero.race.history', JSON.stringify([
      {race: 'RACE1', player: 'p1', name, wpm: 96, accuracy: 98, place: 1, date: now - 7200_000},
      {race: 'RACE2', player: 'p1', name, wpm: 88, accuracy: 95, place: 2, date: now - 5400_000},
    ]))
    const seededRuns = Array.from({length: 19}, (_, i) => {
      const agoMs = (i + 1) * 3_600_000
      const modes = [
        'time 15s · english',
        'time 30s · english 1k',
        'words 25 · english',
        'Python · Hard',
        'JavaScript · time',
      ]
      return {
        id: `seed-${i}`,
        date: now - agoMs,
        wpm: 72 + (i % 6) * 6,
        rawWpm: 78 + (i % 6) * 6,
        accuracy: 94 + (i % 5),
        consistency: 86 + (i % 8),
        ms: 30000,
        chars: {correct: 180 + i * 3, incorrect: 2, extra: 0, missed: 1},
        mode: modes[i % modes.length],
        keys: {a: {attempts: 20, missed: i === 0 ? 5 : 0, latency: 120, samples: 15}},
        grams: {th: i === 0 ? 3 : 0},
      }
    })
    seededRuns.push({
      id: 'RACE1-p1',
      date: now - 7200_000,
      wpm: 96,
      rawWpm: 99,
      accuracy: 98,
      consistency: 92,
      ms: 25000,
      chars: {correct: 210, incorrect: 2, extra: 0, missed: 0},
      mode: 'words · Lethal Race',
      keys: {},
      grams: {},
    })
    localStorage.setItem('typero.telemetry.v1', JSON.stringify({runs: seededRuns}))
  }, username)

  await page.goto('/')
  await page.locator('#typeroUserBadge').click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.getByRole('heading', {name: `@${username}`})).toBeVisible()
  await expect(page.locator('.profile-level-pill')).toContainText('Lv.')
  await expect(page.locator('.profile-headline-metrics')).toContainText('26')
  await shot(page, info, '17_profile_dark')

  // Personal Bests tabs: Type -> Code Practice -> Race VS (Supercar + Garage) -> Learn Course
  const pbTabs = page.getByRole('radiogroup', {name: 'Personal best category'})
  await expect(page.locator('.profile-type-pbs')).toContainText('30s')
  await pbTabs.getByRole('radio', {name: 'Code Practice', exact: true}).click()
  await expect(page.locator('.profile-code-grid')).toContainText('Python')
  await pbTabs.getByRole('radio', {name: 'Race VS', exact: true}).click()
  await expect(page.locator('.profile-garage-spotlight')).toContainText('Crimson Carbon')
  await expect(page.locator('.profile-supercar-preview svg')).toBeVisible()
  await page.getByRole('button', {name: 'Open Garage →'}).click()
  const garageDialog = page.getByRole('dialog', {name: 'Garage', exact: true})
  await expect(garageDialog).toBeVisible()
  await garageDialog.getByRole('button', {name: 'Close', exact: true}).click()
  await expect(garageDialog).toBeHidden()
  await pbTabs.getByRole('radio', {name: 'Learn Course', exact: true}).click()
  await expect(page.locator('.profile-learn-grid')).toContainText('2 / 435')
  await expect(page.locator('.profile-learn-grid')).toContainText('★ 5 / 1305')

  // Heatmap period switch & tooltip hover
  await page.getByRole('combobox', {name: 'Heatmap timeframe'}).click()
  await page.getByRole('option', {name: 'Last 6 months'}).click()
  await expect(page.locator('.profile-heatmap-col')).toHaveCount(26)
  await page.locator('.profile-heatmap-cell[data-level]:not([data-level="0"])').first().hover()
  await expect(page.locator('.profile-heatmap-tooltip')).toContainText(/sessions?/)

  // Chart toggles, filters, history pagination & CSV download
  await page.getByRole('button', {name: /Avg of 100/}).click()
  await expect(page.locator('.profile-line-avg100')).toBeVisible()
  await expect(page.locator('.profile-history-table tbody tr')).toHaveCount(15)
  await page.getByRole('button', {name: 'Load More'}).click()
  await expect(page.locator('.profile-history-table tbody tr')).toHaveCount(23)

  await page.getByRole('radiogroup', {name: 'Filter by mode'}).getByRole('radio', {name: 'Type', exact: true}).click()
  await expect(page.locator('.profile-history-table tbody tr')).toHaveCount(12)

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', {name: 'Export CSV'}).click()
  const csvDownload = await downloadPromise
  expect(csvDownload.suggestedFilename()).toBe(`typero-${username}-sessions.csv`)

  // Edit Username inline dialog
  await page.getByRole('button', {name: 'Edit Username'}).click()
  const editDialog = page.getByRole('dialog', {name: 'Edit Username'})
  await expect(editDialog).toBeVisible()
  const editField = editDialog.locator('#profile-username-input')
  await editField.fill('sid_pro')
  await editDialog.getByRole('button', {name: 'Save username'}).click()
  await expect(editDialog).toBeHidden()
  await expect(page.locator('#typeroUserBadge')).toHaveText('@sid_pro')
  await expect(page.getByRole('heading', {name: '@sid_pro'})).toBeVisible()

  // Aveno light theme parity & mobile horizontal fit
  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await shot(page, info, '18_profile_light')
  await page.setViewportSize({width: 375, height: 812})
  await expect.poll(() => fit(page)).toBe(true)
  expect(errors).toEqual([])
})

test('Learn Ngram Type chunk trainer, pass/fail thresholds, custom dialog, and themes', async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })

  await page.addInitScript(name => localStorage.setItem('typero.username', name), username)
  await page.setViewportSize({width: 1440, height: 900})
  await page.goto('/learn')

  await expect(page.locator('.course-features > section')).toHaveCount(3)
  await expect(page.getByRole('heading', {name: 'Ngram Type'})).toBeVisible()
  await page.getByRole('button', {name: 'Start Ngram →'}).click()
  await expect(page).toHaveURL(/\/learn\/ngram$/)
  await expect(page.getByRole('navigation', {name: 'Workspace'}).getByRole('link', {name: 'Learn'})).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.ngram-lesson-counter')).toHaveText('Lesson 1 / 25')

  await page.getByRole('radiogroup', {name: 'Ngram source'}).getByRole('radio', {name: 'Trigrams'}).click()
  await page.getByRole('radiogroup', {name: 'Ngram frequency scope'}).getByRole('radio', {name: 'Top 100'}).click()
  await expect(page.locator('.ngram-lesson-counter')).toHaveText('Lesson 1 / 50')
  await page.getByRole('button', {name: 'Next →'}).click()
  await expect(page.locator('.ngram-lesson-counter')).toHaveText('Lesson 2 / 50')
  await page.getByRole('button', {name: '← Prev'}).click()
  await expect(page.locator('.ngram-lesson-counter')).toHaveText('Lesson 1 / 50')

  // Return to Bigrams Top 50, force a threshold miss via accuracy < 100%, then pass cleanly
  await page.getByRole('radiogroup', {name: 'Ngram source'}).getByRole('radio', {name: 'Bigrams'}).click()
  await page.getByRole('radiogroup', {name: 'Ngram frequency scope'}).getByRole('radio', {name: 'Top 50'}).click()

  const getPromptText = () => page.evaluate(() =>
    Array.from(document.querySelectorAll('.ngram-chars-wrap [data-ngram-char]')).map(el => el.textContent ?? '').join(''))

  const firstChunk = await getPromptText()
  expect(firstChunk.trim().split(/\s+/).length).toBe(6)
  await page.locator('.ngram-prompt-stage').click()
  await humanType(page, '!' + firstChunk.slice(1))
  await expect(page.locator('.ngram-outcome-banner')).toContainText('Threshold missed')
  await expect(page.locator('.ngram-lesson-counter')).toHaveText('Lesson 1 / 25')

  await page.locator('#ngram-threshold-wpm').fill('1')
  await page.locator('#ngram-threshold-wpm').press('Enter')
  await page.locator('.ngram-prompt-stage').click()
  await humanType(page, firstChunk)
  await expect(page.locator('.ngram-outcome-banner')).toContainText('Passed ·')
  await expect(page.locator('.ngram-lesson-counter')).toHaveText('Lesson 2 / 25')
  await expect(page.locator('.ngram-stats-footer')).not.toContainText('Average WPM—')
  await shot(page, info, '19_ngram_dark')

  // Custom dialog & Aveno Light theme + mobile fit
  await page.getByRole('radiogroup', {name: 'Ngram source'}).getByRole('radio', {name: 'Custom'}).click()
  const customModal = page.getByRole('dialog', {name: 'Custom Ngrams'})
  await expect(customModal).toBeVisible()
  await customModal.getByLabel('Custom ngrams list').fill('alpha beta')
  await customModal.getByRole('button', {name: 'Apply custom ngrams'}).click()
  await expect(customModal).toBeHidden()
  await expect(page.locator('.ngram-lesson-counter')).toHaveText('Lesson 1 / 1')

  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await shot(page, info, '20_ngram_light')
  await page.setViewportSize({width: 375, height: 812})
  await expect.poll(() => fit(page)).toBe(true)
  expect(errors).toEqual([])
})

test('Type Read Ahead mode, Settings switch, Esc Command Palette, opaque mask & theme parity', async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })

  await page.addInitScript(name => localStorage.setItem('typero.username', name), username)
  await page.setViewportSize({width: 1440, height: 900})
  await page.goto('/')

  // Switch to Words 25, verify borderless wide 1920x1080 normal density & centered Tape mode first
  await page.setViewportSize({width: 1920, height: 1080})
  await page.getByRole('radiogroup', {name: 'Typing mode'}).getByRole('radio', {name: 'words'}).click()
  await expect(page.locator('.monkey-word').first()).toBeVisible()
  const stream = page.locator('.monkey-viewport-wrap')
  await expect(stream).toHaveCSS('border-top-width', '0px')
  await stream.focus()
  await expect(stream).toHaveCSS('outline-style', 'none')
  const lineMetrics = await page.evaluate(() => {
    const words = Array.from(document.querySelectorAll<HTMLElement>('.monkey-word'))
    const firstTop = words[0]?.getBoundingClientRect().top ?? 0
    const row1Count = words.filter(el => Math.abs(el.getBoundingClientRect().top - firstTop) < 6).length
    const wrapW = document.querySelector('.monkey-viewport-wrap')!.getBoundingClientRect().width
    return { row1Count, wrapW }
  })
  expect(lineMetrics.wrapW).toBeCloseTo(1280, -1)
  expect(lineMetrics.row1Count).toBeGreaterThanOrEqual(7)

  // Verify Tape Mode starts centered (50%) and has soft horizontal edge fade mask
  await page.getByRole('button', {name: 'Typing settings'}).click()
  const settingsDialog = page.getByRole('dialog', {name: 'Typing Settings'})
  await expect(settingsDialog).toBeVisible()
  await settingsDialog.getByRole('radiogroup', {name: 'Tape mode'}).getByRole('radio', {name: 'Word'}).click()
  await settingsDialog.getByRole('button', {name: 'Close'}).click()
  await expect(settingsDialog).toBeHidden()
  await expect.poll(async () => {
    const vp = page.locator('.monkey-words-viewport').evaluate(el => el.getBoundingClientRect())
    const ch0 = page.locator('[data-word="0"] [data-char="0"]').evaluate(el => el.getBoundingClientRect())
    const [v, c] = await Promise.all([vp, ch0])
    return Math.abs((c.left - v.left) - v.width * 0.5)
  }).toBeLessThan(20)
  expect(await page.locator('.monkey-words-viewport').evaluate(el => getComputedStyle(el).maskImage)).toContain('linear-gradient')
  await shot(page, info, '23_tape_centered_dark')

  // Now toggle Read Ahead ON: Word 1 remains uncovered at index 0; mask engages on Word 2+
  await page.getByRole('button', {name: 'Typing settings'}).click()
  await expect(settingsDialog).toBeVisible()
  await settingsDialog.getByRole('switch', {name: 'Read ahead'}).click()
  await settingsDialog.getByRole('button', {name: 'Close'}).click()
  await expect(settingsDialog).toBeHidden()

  await expect(stream).toHaveAttribute('data-read-ahead', 'true')
  await expect(stream).toHaveAttribute('data-tape', 'word')
  await expect(page.locator('.monkey-readahead-badge')).toHaveText('READ AHEAD · Lead: 2')
  await expect(page.locator('.monkey-word[data-zone="masked"]')).toHaveCount(0)
  await expect(page.locator('.monkey-read-ahead-mask')).toHaveCount(0)
  await expect(page.locator('.monkey-caret')).toBeVisible()
  await expect(page.locator('[data-word="0"] .monkey-char').first()).not.toHaveCSS('color', 'rgba(0, 0, 0, 0)')

  // Mistype Word 1 and Space forward onto Word 2: mask engages from Word 2 onward, Word 1 stays dimmed in past zone
  await stream.focus()
  await humanType(page, 'zzz ')
  await expect(page.locator('.monkey-word').nth(0)).toHaveAttribute('data-zone', 'past')
  await expect(page.locator('.monkey-word').nth(0)).toHaveClass(/has-error/)
  await expect(page.locator('.monkey-word').nth(1)).toHaveAttribute('data-zone', 'masked')
  await expect(page.locator('.monkey-word').nth(2)).toHaveAttribute('data-zone', 'masked')
  await expect(page.locator('.monkey-word').nth(3)).toHaveAttribute('data-zone', 'ahead')
  const mask = page.locator('.monkey-read-ahead-mask')
  await expect(mask).toBeVisible()
  await expect(mask).toHaveCSS('border-radius', '3px')
  await expect(mask).toHaveCSS('box-shadow', 'none')
  await expect(mask).toHaveCSS('border-left-color', 'rgb(255, 55, 95)')
  expect(await page.locator('.monkey-word[data-zone="masked"] .monkey-char').first().evaluate(el => getComputedStyle(el).color)).toBe('rgba(0, 0, 0, 0)')
  await shot(page, info, '21_read_ahead_dark')

  // Adjust Read Ahead Lead via Esc Command Palette
  await page.keyboard.press('Escape')
  const palette = page.getByRole('dialog', {name: 'Command palette'})
  await expect(palette).toBeVisible()
  await palette.getByRole('combobox', {name: 'Search commands'}).fill('read ahead lead')
  await palette.getByRole('option', {name: /Read ahead lead/}).click()
  const leadInput = palette.getByLabel('Read ahead lead')
  await leadInput.fill('3')
  await palette.getByRole('button', {name: 'Apply'}).click()
  await expect(palette).toBeHidden()
  await expect(page.locator('.monkey-readahead-badge')).toHaveText('READ AHEAD · Lead: 3')
  await expect(page.locator('.monkey-word[data-zone="masked"]')).toHaveCount(3)

  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await stream.focus()
  await expect(stream).toHaveCSS('outline-style', 'none')
  await shot(page, info, '22_read_ahead_light')
  await page.setViewportSize({width: 375, height: 812})
  await expect.poll(() => fit(page)).toBe(true)
  expect(errors).toEqual([])
})

test('Anti-cheat 4-layer defense & localStorage integrity block cheats in Obsidian and Aveno', async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })

  await page.addInitScript(name => localStorage.setItem('typero.username', name), username)
  await page.setViewportSize({width: 1440, height: 900})

  // Step 1: Verify Liquid Glass Google Login CTA + Modal Backdrop (no bleed) over /race in Obsidian & Aveno
  await page.goto('/race')
  await page.getByRole('button', {name: 'Account', exact: true}).click()
  const accountDialog = page.getByRole('dialog', {name: 'Account & Cloud Sync'})
  await expect(accountDialog).toBeVisible()
  const googleBtn = accountDialog.getByRole('button', {name: 'Continue with Google'})
  await expect(googleBtn).toBeVisible()
  await expect(googleBtn).toBeDisabled()
  await expect(accountDialog).toContainText('Sync your stars, settings, stats, and Garage across devices.')
  await expect(accountDialog).toContainText('Cloud sync is currently offline — Guest Mode is saving all progress locally.')
  const modalLayerStyle = await page.evaluate(() => {
    const bd = document.querySelector('[role="presentation"][data-open]') ?? document.querySelector('.typero-modal-backdrop')
    const modal = document.querySelector('.typero-modal')
    const bdCs = bd ? getComputedStyle(bd) : null
    const mCs = modal ? getComputedStyle(modal) : null
    return {
      backdropBlur: bdCs?.backdropFilter ?? '',
      backdropBg: bdCs?.backgroundColor ?? '',
      backdropZ: bdCs?.zIndex ?? '',
      modalBg: mCs?.backgroundColor ?? '',
    }
  })
  expect(modalLayerStyle.backdropBlur).toContain('blur(')
  expect(modalLayerStyle.backdropZ).toBe('40')
  expect(modalLayerStyle.modalBg).not.toBe('rgba(0, 0, 0, 0)')
  await shot(page, info, '27_race_account_dark')
  await page.keyboard.press('Escape')
  await expect(accountDialog).toBeHidden()
  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('html[data-sweep]')).toHaveCount(0, {timeout: 7000})
  await page.getByRole('button', {name: 'Account', exact: true}).click()
  await expect(accountDialog).toBeVisible()
  await shot(page, info, '28_race_account_light')
  await page.mouse.click(16, 120)
  await expect(accountDialog).toBeHidden()
  await page.getByRole('radio', {name: 'Obsidian'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html[data-sweep]')).toHaveCount(0, {timeout: 7000})

  await page.goto('/learn/ngram')
  await page.getByRole('button', {name: 'Account', exact: true}).click()
  await expect(accountDialog).toBeVisible()
  await shot(page, info, '26_account_google_dark')
  const optOutSwitch = accountDialog.getByRole('switch', {name: 'Leaderboard Opt-Out'})
  await expect(optOutSwitch).toHaveAttribute('aria-checked', 'false')
  await optOutSwitch.click()
  await expect(optOutSwitch).toHaveAttribute('aria-checked', 'true')
  expect(await page.evaluate(() => window.TyperoAntiCheat?.readModeration?.().lbOptOut)).toBe(true)
  await optOutSwitch.click()
  await expect(optOutSwitch).toHaveAttribute('aria-checked', 'false')
  await accountDialog.getByRole('button', {name: 'Close', exact: true}).click()
  await expect(accountDialog).toBeHidden()

  // Step 2: Aveno Light — Layer 1 synthetic block & Soft Strike 1 ("Failed to save result: possible bot detected", no instant ban)
  await page.getByRole('radio', {name: 'Aveno'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('html[data-sweep]')).toHaveCount(0, {timeout: 7000})
  await page.locator('.ngram-prompt-stage').click()
  const firstNgram = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.ngram-chars-wrap [data-ngram-char]')).map(el => el.textContent ?? '').join(''))
  await page.evaluate(ch => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true }))
  }, firstNgram[0])
  await expect(page.locator('.ngram-chars-wrap .is-correct')).toHaveCount(0)
  await page.keyboard.type(firstNgram, { delay: 48 })
  await expect(page.locator('.anticheat-banner')).toContainText('Failed to save result: possible bot detected')
  expect(await page.evaluate(() => {
    const mod = window.TyperoAntiCheat?.readModeration?.()
    return { count: mod?.anticheatStrikes.count, banned: mod?.banned }
  })).toEqual({ count: 1, banned: false })
  await shot(page, info, '25_anticheat_invalidated_light')

  // Step 3: Obsidian Dark — Type mode Layer 1 paste/synthetic guard & hard tamper auto-ban (> 450 WPM zero-delay burst)
  await page.getByRole('radio', {name: 'Obsidian'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html[data-sweep]')).toHaveCount(0, {timeout: 7000})
  await page.goto('/')
  await page.getByRole('radio', {name: 'custom', exact: true}).click()
  await page.getByRole('button', {name: 'change', exact: true}).click()
  const customDialog = page.getByRole('dialog', {name: 'Custom Text'})
  await customDialog.locator('textarea').fill('clean human bot check verify')
  await customDialog.getByRole('button', {name: 'Use Text'}).click()
  await expect(customDialog).toBeHidden()

  const stream = page.locator('.monkey-viewport-wrap')
  await stream.focus()
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, cancelable: true }))
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true, cancelable: true }))
  })
  await expect(page.locator('.monkey-word .is-correct')).toHaveCount(0)

  const pasteBlocked = await page.evaluate(() => {
    const el = document.querySelector('.monkey-viewport-wrap')!
    const dt = new DataTransfer()
    dt.setData('text/plain', 'clean human bot check verify')
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
    return !el.dispatchEvent(ev)
  })
  expect(pasteBlocked).toBe(true)
  await expect(page.locator('.monkey-word .is-correct')).toHaveCount(0)

  await page.keyboard.type('clean human bot check verify', { delay: 0 })
  await expect(page.locator('.anticheat-banner')).toBeVisible()
  await expect(page.locator('.anticheat-banner')).toContainText('Failed to save result: possible bot detected')
  await shot(page, info, '24_anticheat_invalidated_dark')
  expect(await page.evaluate(() => window.TyperoProgress.read('typero.telemetry.v1', {runs: []}).runs)).toHaveLength(0)
  expect(await page.evaluate(() => window.TyperoProgress.getStats().peak)).toBe(0)

  // If CPU/IPC paced the burst under 450 WPM (soft Strike 2), trigger Strike 3 via Repeat Test to deterministically hit auto-ban
  const bannedYet = await page.evaluate(() => Boolean(window.TyperoAntiCheat?.readModeration?.().banned))
  if (!bannedYet) {
    await page.getByRole('button', {name: 'Repeat Test', exact: true}).click()
    await stream.focus()
    await page.keyboard.type('clean human bot check verify', { delay: 0 })
    await expect(page.locator('.anticheat-banner')).toBeVisible()
  }

  expect(await page.evaluate(() => ({
    banned: window.TyperoAntiCheat?.readModeration?.().banned,
    blocked: window.TyperoAntiCheat?.isIdentifierBlocklisted?.('typero_qa'),
  }))).toEqual({ banned: true, blocked: true })

  // Step 4: Verify banned Account reset block + notice, Profile Dashboard ban notice + tamper rejection, and Race VS sandbox
  await page.getByRole('button', {name: 'Account', exact: true}).click()
  await expect(accountDialog).toBeVisible()
  await expect(accountDialog.getByRole('alert', {name: 'Account ban status'})).toContainText('Account Banned')
  const resetBtn = accountDialog.getByRole('button', {name: 'Reset Account'})
  await expect(resetBtn).toBeDisabled()
  await expect(accountDialog.locator('#account-reset-status')).toContainText('Banned users cannot reset their account')
  expect(await page.evaluate(() => window.TyperoAntiCheat?.resetAccountData?.())).toEqual({
    ok: false,
    error: 'Banned users cannot reset their account',
  })
  await accountDialog.getByRole('button', {name: 'Close', exact: true}).click()

  await page.goto('/race')
  await expect(page.locator('#private-status')).toContainText('Sandbox · banned account')
  await page.getByRole('button', {name: 'Start Race', exact: true}).click()
  await expect(page.locator('#race-input')).toBeEnabled({timeout: 16_000})
  const racePasteBlocked = await page.evaluate(() => {
    const inp = document.getElementById('race-input')!
    const dt = new DataTransfer()
    dt.setData('text/plain', 'tamper')
    return !inp.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  })
  expect(racePasteBlocked).toBe(true)

  // Inject absurd localStorage tamper (wpm: 1000, peak: 999) and verify sanitization + Ban notice on Profile
  await page.evaluate(() => {
    localStorage.setItem('typero.progress.v1', JSON.stringify({ peak: 999, days: ['2026-12-17'], bestStreak: 1, wins: {} }))
    localStorage.setItem('typero.telemetry.v1', JSON.stringify({
      runs: [{ id: 'fake-1000', date: Date.now(), wpm: 1000, rawWpm: 1100, accuracy: 100, ms: 5000, mode: 'time 30s · english' }],
    }))
  })
  await page.goto('/profile')
  await expect(page.getByRole('alert', {name: 'Account moderation notice'})).toContainText('Account Banned')
  await expect(page.locator('.profile-headline-metrics')).not.toContainText('1000')
  await expect(page.locator('.profile-type-pbs')).not.toContainText('1000')
  expect(await page.evaluate(() => window.TyperoProgress.getStats().peak)).toBe(0)
  expect(errors).toEqual([])
})
