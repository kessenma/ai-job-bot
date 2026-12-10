// Company names and job titles as they appear in German job ads.

const LEGAL_SUFFIXES = [
  'gmbh & co\\. kgaa', 'gmbh & co\\. kg', 'gmbh & co kg', 'ag & co\\. kg', 'se & co\\. kg', '& co\\. kg', '& co\\. ohg', '& co kg',
  'ggmbh', 'gmbh', 'mbh', 'ug \\(haftungsbeschränkt\\)', 'ug', 'kgaa', 'kg', 'ohg', 'gbr', 'e\\.v\\.', 'ev',
  'ag', 'se', 'sa', 'sarl', 'sàrl', 'sagl', 'bv', 'b\\.v\\.', 'nv', 'n\\.v\\.', 'ab', 'oy', 'as', 'aps', 'spa', 's\\.p\\.a\\.', 'srl',
  'inc\\.', 'inc', 'llc', 'ltd\\.', 'ltd', 'limited', 'plc', 'corp\\.', 'corp', 'co\\.', 'stiftung',
]
const SUFFIX_RE = new RegExp(`(?:[\\s,]+(?:${LEGAL_SUFFIXES.join('|')}))+\\s*$`, 'i')

/** Key used to tell whether two spellings name the same company: "go-e Labs GmbH" and "GO-E LABS" match. */
export function companyNameKey(name: string): string {
  let s = name.normalize('NFKC').toLowerCase().trim()
  // Branch suffixes: "FERCHAU GmbH Niederlassung Dortmund" -> "ferchau gmbh"
  s = s.replace(/\s+-(?:\s+.*)?$/, '') // "DIS AG - Office & Management -"
  s = s.replace(/\s+(?:niederlassung|nl\.|standort|filiale|zweigniederlassung)\s+.*$/i, '')
  for (let i = 0; i < 3; i++) s = s.replace(SUFFIX_RE, '').trim()
  return s
    .replace(/[“”"'’`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Removes gender tags like (m/w/d), (all genders) and trailing stars from job titles. */
export function cleanJobTitle(title: string): string {
  return title
    .replace(/\s*[([]\s*(?:[mwfdx]\s*[/|,]\s*)+[mwfdx]\s*[)\]]/gi, '')
    .replace(/\s*[([]\s*(?:all genders?|gn|genderneutral|w\/m\/d|m\/f\/x|d\/f\/m)\s*\*?\s*[)\]]/gi, '')
    .replace(/(?<=\p{L})[:*_/]in(nen)?\b/gu, '') // Entwickler:in, Entwickler*innen, Entwickler/in
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s–-]+$/, '')
    .trim()
}

/**
 * Recruiting and staffing agencies that are common in German IT job ads. Matched on companyNameKey,
 * so branch names ("FERCHAU GmbH Niederlassung Dortmund") match too. Only a hint: the Arbeitsagentur
 * also flags agency ads itself.
 */
const KNOWN_AGENCIES = [
  'hays', 'hays professional solutions', 'ferchau', 'dis', 'randstad', 'randstad professional', 'michael page',
  'page personnel', 'robert half', 'gulp', 'gulp information services', 'akkodis', 'modis', 'computer futures',
  'harvey nash', 'adecco', 'manpower', 'manpowergroup', 'experis', 'brunel', 'amadeus fire', 'allgeier experts',
  'etengo', 'solcom', 'freelancermap', 'westhouse', 'avantgarde experts', 'jobvalley', 'orizon', 'persona service',
  'recruitit consulting', 'darwin recruitment', 'frank recruitment group', 'nigel frank', 'jefferson frank',
  'hirecode', 'trinity personal', 'kienbaum', 'hager unternehmensberatung', 'interim group', 'yacht', 'sthree',
  'progressive recruitment', 'real staffing', 'hydrogen group', 'skillwork', 'tempton', 'piening', 'timepartner',
]
const AGENCY_KEYS = new Set(KNOWN_AGENCIES)

export function isKnownAgency(name: string): boolean {
  const key = companyNameKey(name)
  if (AGENCY_KEYS.has(key)) return true
  const first = key.split(' ')[0] ?? ''
  return ['hays', 'ferchau', 'randstad', 'gulp', 'akkodis', 'adecco', 'manpower', 'brunel', 'experis'].includes(first)
}
