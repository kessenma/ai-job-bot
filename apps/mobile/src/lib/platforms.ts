const LABELS: Record<string, string> = {"greenhouse": "Greenhouse", "lever": "Lever", "ashby": "Ashby", "personio": "Personio", "recruitee": "Recruitee", "smartrecruiters": "SmartRecruiters", "workable": "Workable", "teamtailor": "Teamtailor"}

export function platformLabel(platform: string): string {
  return LABELS[platform] ?? platform
}
