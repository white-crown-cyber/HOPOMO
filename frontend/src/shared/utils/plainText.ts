// Text posts are saved with their formatting. Previews, copying and labels need only the words.
export function plainText(value: string): string {
  if (!/[<&]/.test(value)) return value
  const spaced = value.replace(/<(br|\/p|\/div|\/li)\s*\/?>/gi, '$& ')
  const words = new DOMParser().parseFromString(spaced, 'text/html').body.textContent ?? ''
  return words.replace(/\s+/g, ' ').trim()
}
