import { beforeEach, describe, expect, it, vi } from 'vitest'
import { load, resetDataForTests } from './data'
import { parseHash } from './route'
import { buildPlan, companyArea, filterItems, hasScore, nextProject, rank, rotate, type Library } from './select'
import { sanitise } from './store'
import { ago, formatDate, freshness, streak } from './time'
import type { Item, Model, Project } from './types'

const now = new Date('2026-12-28T06:00:00Z')
const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, headline: `Headline ${id}`, org: 'OpenAI', published: '2026-12-27T12:00:00Z', url: `https://x.example/${id}`, source: 'S', source_id: 's',
  tier: 'official', confidence: 'confirmed', kind: 'agent', topics: ['agents'],
  relevance: { agent: { score: 5, why: 'a' }, eval: { score: 2, why: 'b' }, voice: { score: 0, why: 'c' } },
  class: 'Important update', class_reason: '', what: 'Text', analysis_by: 'rules', first_seen: '', also: [], ...over,
})
const project = (id: string, difficulty: Project['difficulty']): Project => ({
  id, title: id, objective: '', difficulty, hours: '1', tech: [], architecture: [], steps: ['a', 'b'], references: [], output: '', criteria: [], tags: [],
})

describe('dates', () => {
  it('labels freshness by age', () => {
    expect(freshness('2026-12-27T12:00:00Z', false, now)).toBe('today')
    expect(freshness('2026-12-26T12:00:00Z', false, now)).toBe('week')
    expect(freshness('2026-12-10T12:00:00Z', false, now)).toBe('background')
  })
  it('gives date-only sources the benefit of the whole day', () => {
    expect(freshness('2026-12-27T00:00:00Z', true, now)).toBe('today')
    expect(freshness('2026-12-26T00:00:00Z', true, now)).toBe('week')
  })
  it('never shifts a date-only value to another day', () => {
    expect(formatDate('2026-12-21T00:00:00Z', { utc: false, dateOnly: true, time: true })).toBe('21 Dec 2026')
    expect(formatDate('2026-12-21', { utc: false, time: true })).toBe('21 Dec 2026')
  })
  it('shows the timezone with a time', () => {
    expect(formatDate('2026-12-21T10:30:00Z', { utc: true, time: true })).toBe('21 Dec 2026, 10:30 UTC')
  })
  it('describes age', () => expect(ago('2026-12-28T03:00:00Z', now)).toBe('3 h ago'))
  it('counts a streak and forgives an unfinished today', () => {
    const days = { '2026-12-25': { done: ['x'] }, '2026-12-26': { done: ['x'] }, '2026-12-27': { done: ['x'] }, '2026-12-28': { done: [] } }
    expect(streak(days, '2026-12-28')).toBe(3)
    expect(streak(days, '2026-12-30')).toBe(0)
  })
})

describe('ranking and filters', () => {
  it('puts fresh items before older, more relevant ones', () => {
    const old = item('old', { published: '2026-12-01T00:00:00Z', relevance: { agent: { score: 10, why: '' }, eval: { score: 10, why: '' }, voice: { score: 10, why: '' } } })
    expect(rank([old, item('new')], now).map((i) => i.id)).toEqual(['new', 'old'])
  })
  it('combines filters', () => {
    const list = [item('a'), item('b', { org: 'Meta' }), item('c', { published: '2026-12-01T00:00:00Z' })]
    expect(filterItems(list, { org: 'OpenAI', from: '2026-12-20' }, {}).map((i) => i.id)).toEqual(['a'])
    expect(filterItems(list, { unread: true }, { a: 'x' }).map((i) => i.id)).toEqual(['b', 'c'])
    expect(filterItems(list, { q: 'headline META' }, {}).map((i) => i.id)).toEqual(['b'])
    expect(filterItems(list, { min: 6 }, {})).toEqual([])
  })
  it('sorts company news into areas', () => {
    expect(companyArea(item('a', { headline: 'X acquires Y', kind: 'model' }))).toBe('Deals')
    expect(companyArea(item('a', { topics: ['api-change'], kind: 'company' }))).toBe('API and pricing')
  })
  it('matches model names across naming styles without mixing versions', () => {
    const model = { name: 'DeepSeek V4.1 Flash' } as Model
    expect(hasScore(model, ['V4.1 Flash (10 Sep)'])).toBe(true)
    expect(hasScore({ name: 'GPT-6.2 Sol' } as Model, ['GPT-6.3 Astra'])).toBe(false)
  })
})

describe('routine', () => {
  const projects = [project('hard', 'Advanced'), project('easy', 'Beginner')]
  it('continues a started project before suggesting a new one', () => {
    expect(nextProject(projects, {})?.id).toBe('easy')
    expect(nextProject(projects, { hard: [0] })?.id).toBe('hard')
    expect(nextProject(projects, { hard: [0, 1], easy: [0, 1] })).toBeUndefined()
  })
  it('rotates to something not studied', () => {
    expect(rotate(['a', 'b', 'c'], (x) => x, { b: 'x' }, 1)).toBe('c')
    expect(rotate(['a'], (x) => x, { a: 'x' }, 5)).toBe('a')
  })
  it('fills blocks without repeating an item and skips read ones', () => {
    const items = [item('n1'), item('n2'), item('n3'), item('n4'), item('m', { kind: 'model' }), item('p', { kind: 'paper' }), item('gone')]
    const lib: Library = { items, agents: [], concepts: [], tools: [], repos: [], projects }
    const plan = buildPlan(lib, { read: { gone: 'x' }, studied: {}, projects: {} }, '2026-12-28', now)
    const all = Object.values(plan).flat()
    expect(new Set(all).size).toBe(all.length)
    expect(all).not.toContain('item:gone')
    expect(plan.news).toHaveLength(3)
    expect(plan.papers).toEqual(['item:p'])
    expect(plan.build).toEqual(['project:easy'])
  })
})

describe('stored progress', () => {
  it('survives damaged data and drops unsafe links', () => {
    expect(sanitise('nonsense').saved).toEqual({})
    const state = sanitise({ saved: { a: { title: 'x', url: 'javascript:alert(1)' }, b: { title: 'y', url: 'https://ok.example' } }, projects: { p: [0, 'x'] }, routine: { bad: 1 } })
    expect(Object.keys(state.saved)).toEqual(['b'])
    expect(state.projects).toEqual({ p: [0] })
    expect(state.routine).toEqual({})
  })
})

describe('routes', () => {
  it('reads page, detail and filters', () => {
    const r = parseHash('#/agents/openai-agents-sdk?tab=x')
    expect([r.page, r.sub, r.params.get('tab')]).toEqual(['agents', 'openai-agents-sdk', 'x'])
    expect(parseHash('').page).toBe('briefing')
    expect(parseHash('#/a/%E0%A4%A').sub).toBe('%E0%A4%A')
  })
})

describe('data loading', () => {
  beforeEach(resetDataForTests)
  it('asks the network once while a request is running', async () => {
    const fetch = vi.fn(async () => new Response('[]', { headers: { 'content-type': 'application/json' } }))
    vi.stubGlobal('fetch', fetch)
    await Promise.all([load('items.json'), load('items.json')])
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
})
