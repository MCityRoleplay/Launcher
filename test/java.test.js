const assert = require('assert/strict')
const { createHash } = require('crypto')
const fs = require('fs')
const http = require('http')
const os = require('os')
const path = require('path')
const { after, before, test } = require('node:test')

const { download, findJava } = require('../app/assets/js/java')

const CONTENT = Buffer.alloc(200000, 'java')
const SHA256 = createHash('sha256').update(CONTENT).digest('hex')
const QUICK = { socket: 300, response: 300 }

let folder, server, url, requests, answer

before(async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher java '))
    server = http.createServer((request, response) => answer(response, ++requests))
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    url = `http://127.0.0.1:${server.address().port}/java.zip`
})

after(() => {
    server.closeAllConnections()
    server.close()
    fs.rmSync(folder, { recursive: true, force: true })
})

/** Download the file from a site that behaves as told. */
async function from(behaviour, sha256 = SHA256) {
    requests = 0
    answer = behaviour
    const file = path.join(folder, 'java.zip'), progress = []
    try {
        await download({ url, size: CONTENT.length, sha256 }, file, received => progress.push(received), QUICK)
    } finally {
        progress.saved = fs.existsSync(file)
    }
    return progress
}

const whole = response => response.end(CONTENT)
const stuck = response => {
    response.writeHead(200, { 'content-length': CONTENT.length })
    response.write(CONTENT.subarray(0, 1000))
}

test('a download tells how far it is', async () => {
    const progress = await from(whole)
    assert.equal(progress.at(-1), CONTENT.length)
    assert.equal(progress.saved, true)
})

test('a connection that drops or stops is tried again', async () => {
    await from((response, n) => n === 1 ? response.destroy() : n === 2 ? stuck(response) : whole(response))
    assert.equal(requests, 3)
})

test('a site that never finishes ends with an error, not with an endless wait', async () => {
    await assert.rejects(from(stuck))
    assert.equal(requests, 3)
    assert.deepEqual(fs.readdirSync(folder), [])
})

test('another file is refused and removed', async () => {
    await assert.rejects(from(whole, '0'.repeat(64)), /not the expected file/)
    assert.deepEqual(fs.readdirSync(folder), [])
})

test('a search that fails, never ends or finds nothing counts as no Java', async () => {
    const search = result => findJava(folder, '21.x', result, 50)
    assert.equal(await search(async () => null), null)
    assert.equal(await search(async () => { throw new Error('damaged settings') }), null)
    assert.equal(await search(() => new Promise(() => {})), null)
    assert.match(await search(async () => ({ path: 'somewhere' })), /^somewhere.*javaw?(\.exe)?$/)
})
