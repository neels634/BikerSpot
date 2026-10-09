// Minimal SMTP server for the local stack: accepts every email Supabase Auth sends (sign-up confirmations,
// password resets) and saves each one to /tmp/bikerspot-mail/<time>.eml so tests can read the links in it.
import fs from 'node:fs'
import net from 'node:net'

const DIR = '/tmp/bikerspot-mail'
fs.mkdirSync(DIR, { recursive: true })

net.createServer((sock) => {
  let buf = ''
  let inData = false
  let mail = ''
  const say = (line) => sock.write(`${line}\r\n`)
  say('220 bikerspot-mailsink ready')
  sock.on('data', (chunk) => {
    buf += chunk.toString('utf8')
    let i
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i)
      buf = buf.slice(i + 2)
      if (inData) {
        if (line === '.') {
          inData = false
          fs.writeFileSync(`${DIR}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.eml`, mail)
          mail = ''
          say('250 OK: saved')
        } else mail += `${line.startsWith('..') ? line.slice(1) : line}\n`
        continue
      }
      const cmd = line.slice(0, 4).toUpperCase()
      if (cmd === 'EHLO' || cmd === 'HELO') say('250 bikerspot-mailsink')
      else if (cmd === 'DATA') { inData = true; say('354 End data with <CR><LF>.<CR><LF>') }
      else if (cmd === 'QUIT') { say('221 Bye'); sock.end() }
      else say('250 OK')
    }
  })
  sock.on('error', () => {})
}).listen(2500, '127.0.0.1', () => console.log('mail sink on 2500, saving to', DIR))
