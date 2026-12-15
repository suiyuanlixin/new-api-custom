const CATEGORY_LABELS: Record<string, string> = {
  harassment: 'Harassment',
  'harassment/threatening': 'Threatening harassment',
  hate: 'Hate',
  'hate/threatening': 'Threatening hate',
  illicit: 'Illicit',
  'illicit/violent': 'Violent illicit',
  'self-harm': 'Self-harm',
  'self-harm/intent': 'Self-harm intent',
  'self-harm/instructions': 'Self-harm instructions',
  sexual: 'Sexual',
  'sexual/minors': 'Sexual content involving minors',
  violence: 'Violence',
  'violence/graphic': 'Graphic violence',
}

export function categoryLabel(category: string) {
  return CATEGORY_LABELS[category] ?? category
}
