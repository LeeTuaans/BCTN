export const extractPlainText = (value = '') => {
  if (!value) return ''
  return value
    .replace(/<[^>]*>/g, ' ') // remove HTML tags
    .replace(/\s+/g, ' ') // collapse whitespace
    .trim()
}
