// Run with: bun test packages/shared
// @ts-ignore bun:test types are only installed where bun runs the tests
import { describe, expect, test } from 'bun:test'
import { cleanJobTitle, companyNameKey, isKnownAgency } from './companies.ts'

describe('companyNameKey', () => {
  test.each([
    ['go-e Labs GmbH', 'go e labs'],
    ['GO-E LABS', 'go e labs'],
    ['Netto Marken-Discount Stiftung & Co. KG', 'netto marken discount'],
    ['FERCHAU GmbH Niederlassung Dortmund', 'ferchau'],
    ['DIS AG - Office & Management -', 'dis'],
    ['EDEKA IT Stiftung & Co. OHG', 'edeka it'],
    ['WellD Sagl', 'welld'],
    ['Google Germany GmbH', 'google germany'],
    ['Acme Inc.', 'acme'],
    ['Zalando SE', 'zalando'],
    ['  Personio  ', 'personio'],
  ])('%s -> %s', (name: string, key: string) => {
    expect(companyNameKey(name)).toBe(key)
  })
})

describe('cleanJobTitle', () => {
  test.each([
    ['React Native Developer (m/w/d)', 'React Native Developer'],
    ['React Native Engineer (m/f/d)', 'React Native Engineer'],
    ['Softwareentwickler (gn) C# / .NET – Cloud-Native Applications', 'Softwareentwickler C# / .NET – Cloud-Native Applications'],
    ['Product Designer / Design Engineer (w/m/d)', 'Product Designer / Design Engineer'],
    ['Senior Engineer (all genders)', 'Senior Engineer'],
    ['Entwickler*in Mobile', 'Entwickler Mobile'],
    ['Full-Stack Entwickler:in', 'Full-Stack Entwickler'],
    ['Softwareentwickler/in Java', 'Softwareentwickler Java'],
    ['Berlin Office Lead', 'Berlin Office Lead'],
    ['Mobile Developer', 'Mobile Developer'],
  ])('%s', (title: string, clean: string) => {
    expect(cleanJobTitle(title)).toBe(clean)
  })
})

describe('isKnownAgency', () => {
  test('agencies', () => {
    expect(isKnownAgency('Hays Professional Solutions GmbH')).toBe(true)
    expect(isKnownAgency('FERCHAU GmbH Niederlassung Rosenheim')).toBe(true)
    expect(isKnownAgency('DIS AG - Office & Management -')).toBe(true)
    expect(isKnownAgency('recruitIT Consulting')).toBe(true)
  })
  test('employers', () => {
    expect(isKnownAgency('go-e Labs GmbH')).toBe(false)
    expect(isKnownAgency('dmTECH GmbH')).toBe(false)
    expect(isKnownAgency('Haysworth Bakery')).toBe(false)
  })
})
