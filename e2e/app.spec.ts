import { expect, test, type Page } from '@playwright/test'

const PAGES = ['briefing', 'routine', 'agents', 'evaluation', 'voice', 'models', 'benchmarks', 'papers', 'radar', 'companies', 'build', 'saved', 'status', 'search?q=agent',
  'agents/langgraph', 'agents?tab=matrix', 'agents?tab=concepts', 'evaluation/deepeval', 'evaluation?tab=matrix', 'evaluation?tab=tools', 'voice?tab=providers', 'voice?tab=testing',
  'models?tab=results', 'benchmarks?tab=history', 'benchmarks?tab=guide', 'briefing?view=week', 'briefing?view=archive', 'companies/openai', 'build/voice-tests']

function watch(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()) })
  return errors
}

/** Fixed clock and fixed items, so tests do not depend on what was collected today. */
async function fixed(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-28T06:00:00Z'))
  const make = (id: string, over: object) => ({
    id, headline: `Headline ${id}`, org: 'OpenAI', published: '2026-12-27T20:00:00Z', url: `https://example.com/${id}`, source: 'Test source', source_id: 't', tier: 'official', confidence: 'confirmed',
    kind: 'agent', topics: ['agents'], relevance: { agent: { score: 9, why: 'Agent reason' }, eval: { score: 3, why: 'Eval reason' }, voice: { score: 0, why: 'Voice reason' } },
    class: 'Important update', class_reason: 'Because.', what: 'What happened.', analysis_by: 'rules', first_seen: '2026-12-28T00:00:00Z', also: [], ...over,
  })
  await page.route('**/data/items.json', (r) => r.fulfill({ json: [
    make('fresh', {}), make('week', { org: 'Meta', published: '2026-12-24T00:00:00Z', kind: 'model' }), make('old', { published: '2026-11-20T00:00:00Z' }),
    make('rumour', { confidence: 'reported', published: '2026-12-25T00:00:00Z', headline: '<img src=x onerror=alert(1)> rumour' }),
  ] }))
}

for (const path of PAGES)
  test(`opens ${path} without errors or sideways scrolling`, async ({ page }) => {
    const errors = watch(page)
    await page.goto(`/#/${path}`)
    await expect(page.locator('main h1')).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
  })

test('the home page answers the six questions', async ({ page }) => {
  await fixed(page)
  await page.goto('/')
  const glance = page.getByTestId('glance')
  for (const q of ['What happened today', 'Which new models matter', 'Which agents are gaining importance', 'What is changing in evaluation', 'What to learn today', 'What to build today'])
    await expect(glance.getByRole('heading', { name: q })).toBeVisible()
  await expect(glance.getByText('Headline fresh')).toBeVisible()
})

test('old items never appear as today, and markup from sources stays text', async ({ page }) => {
  await fixed(page)
  await page.goto('/#/briefing?view=day')
  await expect(page.getByTestId('item')).toHaveCount(1)
  await page.getByRole('button', { name: 'Last 60 days' }).click()
  await expect(page.getByTestId('item')).toHaveCount(4)
  await expect(page.getByTestId('item').filter({ hasText: 'Headline old' }).getByText('Background', { exact: true })).toBeVisible()
  const rumour = page.getByTestId('item').filter({ hasText: 'rumour' })
  await expect(rumour.getByText('Reported', { exact: true })).toBeVisible()
  await expect(rumour.locator('img')).toHaveCount(0)
})

test('filters live in the address and survive a reload', async ({ page }) => {
  await fixed(page)
  await page.goto('/#/briefing?view=all')
  await page.getByRole('button', { name: 'Show filters' }).click()
  await page.getByLabel('Company').selectOption('Meta')
  await expect(page.getByTestId('item')).toHaveCount(1)
  expect(page.url()).toContain('org=Meta')
  await page.reload()
  await expect(page.getByTestId('item')).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByTestId('item')).toHaveCount(4)
})

test('read state and bookmarks are remembered', async ({ page }) => {
  await fixed(page)
  await page.goto('/#/briefing?view=day')
  await page.getByRole('button', { name: 'Bookmark: Headline fresh' }).click()
  await page.getByRole('button', { name: 'Mark as read' }).click()
  await page.getByLabel('Unread only').check()
  await expect(page.getByTestId('item')).toHaveCount(0)
  await page.goto('/#/saved')
  await page.reload()
  await expect(page.getByRole('link', { name: /Headline fresh/ })).toBeVisible()
})

test('details explain the score and admit when there is no analysis', async ({ page }) => {
  await fixed(page)
  await page.goto('/#/briefing?view=day')
  await page.getByRole('button', { name: /Show details/ }).click()
  await expect(page.getByText('Agent reason')).toBeVisible()
  await expect(page.getByText(/nobody has written an analysis yet/)).toBeVisible()
})

test('the routine keeps its picks and progress', async ({ page }) => {
  await fixed(page)
  await page.goto('/#/routine')
  await expect(page.getByTestId('routine-progress')).toContainText('0 of')
  await page.getByRole('checkbox').first().check()
  await expect(page.getByTestId('routine-progress')).toContainText('1 of')
  const titles = await page.locator('main ol a').allTextContents()
  await page.reload()
  await expect(page.getByTestId('routine-progress')).toContainText('1 of')
  expect(await page.locator('main ol a').allTextContents()).toEqual(titles)
})

test('models can be compared side by side', async ({ page }) => {
  await page.goto('/#/models')
  const boxes = page.getByRole('checkbox', { name: /^Compare / })
  await boxes.nth(0).check()
  await boxes.nth(1).check()
  await expect(page.getByRole('region', { name: 'Side by side comparison' }).getByRole('columnheader')).toHaveCount(3)
})

test('project steps are saved', async ({ page }) => {
  await page.goto('/#/build/mcp-server')
  await page.getByRole('checkbox').first().check()
  await page.goto('/#/build')
  await expect(page.getByText('1 of 6 steps')).toBeVisible()
})

test('search finds reference notes', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox', { name: 'Search everything' }).fill('trajectory')
  await expect(page.getByRole('link', { name: 'Implement agent trajectory evaluation' })).toBeVisible()
})

test('a failed download is explained and can be retried', async ({ page }) => {
  let broken = true
  await page.route('**/data/items.json', (r) => (broken ? r.fulfill({ status: 503 }) : r.fulfill({ json: [] })))
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('503')
  broken = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('failing and stale sources are announced', async ({ page }) => {
  await page.route('**/data/status.json', (r) => r.fulfill({ json: { generated_at: '2026-01-01T00:00:00Z', sections: { papers: '2026-01-01T00:00:00Z' }, sources: {
    a: { id: 'a', name: 'arXiv API', tier: 'data', url: '', schedule: 'daily', sections: ['papers'], ok: false, last_attempt: null, last_success: '2026-01-01T00:00:00Z', count: 3, error: 'HTTP 503', note: null, failures: 4 } } } }))
  await page.goto('/#/papers')
  await expect(page.getByText(/has not been refreshed for/)).toBeVisible()
  await expect(page.getByText('1 of 1 sources for this section failed')).toBeVisible()
  await page.getByRole('link', { name: 'See details' }).click()
  await expect(page.getByText('Failed 4 times')).toBeVisible()
})

test('progress can be exported and imported', async ({ page }) => {
  await page.goto('/#/agents/langgraph')
  await page.getByRole('button', { name: 'Bookmark: LangGraph' }).click()
  await page.goto('/#/saved')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export' }).click()
  const path = await (await download).path()
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.getByText('No bookmarks yet')).toBeVisible()
  await page.getByLabel('Progress file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('alert')).toContainText('Nothing was changed')
  await page.getByLabel('Progress file').setInputFiles(path)
  await expect(page.getByRole('link', { name: 'LangGraph' })).toBeVisible()
})

test('dark mode is remembered', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Use dark mode' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('the menu works on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The sidebar is always visible on wide screens')
  await page.goto('/')
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('navigation').getByRole('link', { name: 'Benchmarks' }).click()
  await expect(page.locator('main h1')).toHaveText('Benchmark tracker')
  await expect(page.getByRole('navigation')).toBeHidden()
})
