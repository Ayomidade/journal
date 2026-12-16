import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

export async function readPassword(secretName) {
  const supplied = process.env[secretName]
  delete process.env[secretName]
  if (supplied !== undefined) return supplied
  if (!process.stdin.isTTY) {
    throw new Error(`Use an interactive terminal or supply ${secretName} through a secret input.`)
  }

  const silentOutput = new Writable({
    write(chunk, encoding, done) {
      done()
    },
  })
  const prompt = createInterface({ input: process.stdin, output: silentOutput, terminal: true })
  const cancel = new AbortController()
  prompt.on('SIGINT', () => cancel.abort())
  try {
    process.stderr.write('Journal account password: ')
    const password = await prompt.question('', { signal: cancel.signal })
    process.stderr.write('\nConfirm password: ')
    const confirmation = await prompt.question('', { signal: cancel.signal })
    if (password !== confirmation) throw new Error('Passwords do not match.')
    return password
  } finally {
    prompt.close()
    process.stderr.write('\n')
  }
}
