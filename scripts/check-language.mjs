import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ignored = new Set([
  '.git',
  '.superpowers',
  'coverage',
  'dist',
  'node_modules',
  'playwright-report',
  'test-results',
])
const resources = new Set([
  'src/test/ru.json',
  'src/locales/ru/domain.json',
  'src/locales/ru/ui.json',
])

function inspect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name)
    if (entry.isDirectory() && !ignored.has(entry.name)) inspect(file)
    if (!entry.isFile() || !/\.(?:[cm]?[jt]sx?|css|html|json|ya?ml)$/.test(file)) continue
    if (resources.has(file.replaceAll('\\', '/'))) continue
    const lines = readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, index) => {
      if (/\p{Script=Cyrillic}/u.test(line)) {
        console.error(`${file}:${index + 1} Move Russian copy to a locale resource.`)
        process.exitCode = 1
      }
    })
  }
}
inspect('.')
