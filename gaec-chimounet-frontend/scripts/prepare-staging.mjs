import { readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const distDirectory = resolve('dist')
const htmlPaths = []

async function collectHtml(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) await collectHtml(path)
    else if (entry.name.endsWith('.html')) htmlPaths.push(path)
  }
}

await collectHtml(distDirectory)

for (const htmlPath of htmlPaths) {
  const html = await readFile(htmlPath, 'utf8')
  const protectedHtml = html.replace(
    /<meta name="robots" content="[^"]*" \/>/,
    '<meta name="robots" content="noindex, nofollow" />',
  )
  await writeFile(htmlPath, protectedHtml)
}

await writeFile(resolve(distDirectory, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
