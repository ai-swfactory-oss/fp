import { describe, expect, it } from 'vitest'

import * as entry from './index'
import { all, type Err, flatMap, fromThrowing, map, mapErr, type Ok, ok, pipe, type Result } from './index'

const value = { name: 'the value' }

const thrown = { name: 'the thrown' }

const error = { kind: 'read-failed' }

const recordingToError = (): { readonly toError: (caught: unknown) => typeof error; readonly calls: unknown[] } => {
  const calls: unknown[] = []
  return {
    toError: caught => {
      calls.push(caught)
      return error
    },
    calls,
  }
}

describe('all collects ok values or returns the first err', () => {
  it('all of ok results returns ok of their values in input order (rejects a reordered list, or a list of the results instead of their values)', () => {
    expect(
      all([
        { ok: true, value: 1 },
        { ok: true, value: 'two' },
        { ok: true, value: 3 },
      ]),
    ).toStrictEqual({ ok: true, value: [1, 'two', 3] })
  })

  it('all returns the first err object itself when several results are err (rejects the last err, a collected list of errors, or a copy of the err)', () => {
    const first: Err<string> = { ok: false, error: 'first' }
    const input: readonly Result<number, string>[] = [{ ok: true, value: 1 }, first, { ok: false, error: 'second' }]

    expect(all(input)).toBe(first)
  })

  it('all returns a frozen ok (rejects an unfrozen result)', () => {
    expect(Object.isFrozen(all([{ ok: true, value: 1 }]))).toBe(true)
  })

  it('all of an empty list returns ok of an empty list (rejects an err, or undefined, for no input)', () => {
    expect(all([])).toStrictEqual({ ok: true, value: [] })
  })
})

const throwing =
  (x: unknown): (() => number) =>
  () => {
    throw x
  }

describe('fromThrowing maps every throw to an err', () => {
  it("fromThrowing returns ok of run's own return value (rejects a fromThrowing that never calls run, or copies its return)", () => {
    const { toError } = recordingToError()
    const output = fromThrowing(() => value, toError)

    expect(output).toStrictEqual({ ok: true, value: { name: 'the value' } })
    expect(output.ok ? output.value : null).toBe(value)
  })

  it('fromThrowing maps a thrown string through toError like any other thrown value (rejects a fromThrowing that maps only Error instances)', () => {
    const output = fromThrowing(throwing('boom'), caught => ({ kind: 'read-failed', thrown: caught }))

    expect(output).toStrictEqual({ ok: false, error: { kind: 'read-failed', thrown: 'boom' } })
  })

  it('fromThrowing returns a frozen result for a return and for a throw (rejects an unfrozen result)', () => {
    const { toError } = recordingToError()

    expect({
      returned: Object.isFrozen(fromThrowing(() => value, toError)),
      threw: Object.isFrozen(fromThrowing(throwing(thrown), toError)),
    }).toEqual({ returned: true, threw: true })
  })
})

const recording = <T, R>(returns: R): { readonly f: (input: T) => R; readonly calls: T[] } => {
  const calls: T[] = []
  return {
    f: input => {
      calls.push(input)
      return returns
    },
    calls,
  }
}

describe('map and flatMap pass an err through untouched', () => {
  it("map applies f to an ok value and wraps its return in ok (rejects a map that returns f's raw output, and a data-first map)", () => {
    expect(
      pipe(
        ok(1),
        map(n => n + 1),
      ),
    ).toStrictEqual({ ok: true, value: 2 })
  })

  it("flatMap applies f to an ok value and returns f's result as it is (rejects a flatMap that wraps f's result again, and a data-first flatMap)", () => {
    const two: Ok<string> = { ok: true, value: 'two' }
    const { f } = recording<number, Ok<string>>(two)

    expect(flatMap(f)({ ok: true, value: 2 })).toBe(two)
  })

  it('map returns the same err object and never calls f (rejects a copy of the err, and a call of f on an err)', () => {
    const input: Err<string> = { ok: false, error: 'e' }
    const { f, calls } = recording<number, number>(0)

    expect(map(f)(input)).toBe(input)
    expect(calls).toEqual([])
  })

  it('flatMap returns the same err object and never calls f (rejects a copy of the err, and a call of f on an err)', () => {
    const input: Err<string> = { ok: false, error: 'e' }
    const { f, calls } = recording<number, Ok<number>>({ ok: true, value: 0 })

    expect(flatMap(f)(input)).toBe(input)
    expect(calls).toEqual([])
  })
})

describe('mapErr maps only an err', () => {
  it("mapErr applies f to an err's error and wraps its return in err (rejects a mapErr that returns f's raw output, maps the ok side, or is data-first)", () => {
    expect(mapErr(e => ({ kind: 'wrapped', inner: e }))({ ok: false, error: 'e' })).toStrictEqual({
      ok: false,
      error: { kind: 'wrapped', inner: 'e' },
    })
  })

  it('mapErr returns a frozen err (rejects an unfrozen result)', () => {
    const input: Err<string> = { ok: false, error: 'e' }
    const { f } = recording<string, string>('mapped')

    expect(Object.isFrozen(mapErr(f)(input))).toBe(true)
  })

  it('mapErr returns the same ok object and never calls f (rejects a copy of the ok, and a call of f on an ok)', () => {
    const input: Ok<number> = { ok: true, value: 1 }
    const { f, calls } = recording<string, string>('mapped')

    expect(mapErr(f)(input)).toBe(input)
    expect(calls).toEqual([])
  })
})

describe('ok and err are frozen literal data', () => {
  const { ok, err } = entry

  const value = { name: 'the value' }

  const error = { name: 'the error' }

  it('ok and err return exactly the literal ok-and-value or ok-and-error object (rejects a class instance, an extra key, or a wrong ok flag)', () => {
    expect({ ok: ok(value), err: err(error) }).toStrictEqual({
      ok: { ok: true, value: { name: 'the value' } },
      err: { ok: false, error: { name: 'the error' } },
    })
  })

  it('ok and err return a frozen object (rejects an unfrozen result)', () => {
    expect({ ok: Object.isFrozen(ok(value)), err: Object.isFrozen(err(error)) }).toEqual({ ok: true, err: true })
  })

  it("ok and err wrap the caller's own reference (rejects a copy of the value or the error)", () => {
    expect(ok(value).value).toBe(value)
    expect(err(error).error).toBe(error)
  })

  it("ok and err leave the wrapped value unfrozen (rejects a deep freeze of the caller's data)", () => {
    ok(value)
    err(error)

    expect({ value: Object.isFrozen(value), error: Object.isFrozen(error) }).toEqual({ value: false, error: false })
  })

  it("the package entry's exported names are exactly all, err, flatMap, fromPromise, fromThrowing, map, mapErr, match, ok and pipe (rejects an export that slips past the type pins)", () => {
    expect(Object.keys(entry).sort()).toEqual([
      'all',
      'err',
      'flatMap',
      'fromPromise',
      'fromThrowing',
      'map',
      'mapErr',
      'match',
      'ok',
      'pipe',
    ])
  })
})

describe('pipe applies each step once, left to right', () => {
  it('pipe with no step returns its value (rejects a pipe that returns undefined or wraps the value)', () => {
    expect(pipe(1)).toBe(1)
  })

  it('pipe applies each step once, left to right (rejects a pipe that composes right to left, or calls a step twice)', () => {
    const recorded: string[] = []
    const appending =
      (letter: string) =>
      (input: string): string => {
        recorded.push(letter)
        return `${input}${letter}`
      }

    expect({ output: pipe('', appending('a'), appending('b'), appending('c')), recorded }).toEqual({
      output: 'abc',
      recorded: ['a', 'b', 'c'],
    })
  })
})
