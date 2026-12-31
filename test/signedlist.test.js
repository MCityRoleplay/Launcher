const assert = require('assert/strict')
const { createHash, generateKeyPairSync, sign } = require('crypto')
const fs = require('fs')
const http = require('http')
const os = require('os')
const path = require('path')
const { afterEach, beforeEach, test } = require('node:test')

const { findWrongFiles } = require('../app/assets/js/filecheck')
const { SignedDistributionAPI } = require('../app/assets/js/signeddistribution')
const { CONTEXT, openList } = require('../app/assets/js/signedlist')

const ours = generateKeyPairSync('ed25519')
const other = generateKeyPairSync('ed25519')
const KEYS = [ours.publicKey.export({ format: 'der', type: 'spki' }).toString('base64')]

function list(issued, name = 'MCity', key = ours.privateKey, context = CONTEXT) {
    const payload = Buffer.from(JSON.stringify({ issued, distribution: { version: '1', servers: [{ id: name, name, modules: [] }] } }))
    return JSON.stringify({
        payload: payload.toString('base64'),
        signature: sign(null, Buffer.concat([Buffer.from(context), payload]), key).toString('base64')
    })
}

test('a signed list opens', () => {
    const { issued, distribution } = openList(list(5), KEYS)
    assert.equal(issued, 5)
    assert.equal(distribution.servers[0].name, 'MCity')
})

test('a list with one byte changed is refused, wherever the byte is', () => {
    const file = JSON.parse(list(5))
    const payload = Buffer.from(file.payload, 'base64')
    for (let i = 0; i < payload.length; i++) {
        const changed = Buffer.from(payload)
        changed[i] ^= 1
        assert.throws(() => openList(JSON.stringify({ ...file, payload: changed.toString('base64') }), KEYS), /signature/)
    }
})

test('a list that is not signed, or signed by others or for something else, is refused', () => {
    const { distribution } = openList(list(5), KEYS)
    assert.throws(() => openList(JSON.stringify(distribution), KEYS), /not signed/)
    assert.throws(() => openList('<html></html>', KEYS), /not JSON/)
    assert.throws(() => openList('null', KEYS), /not signed/)
    assert.throws(() => openList(list(5, 'MCity', other.privateKey), KEYS), /signature/)
    assert.throws(() => openList(list(5, 'MCity', ours.privateKey, 'something else\n'), KEYS), /signature/)
    assert.throws(() => openList(JSON.stringify({ ...JSON.parse(list(5)), signature: '' }), KEYS), /signature/)
    assert.throws(() => openList(list('5'), KEYS), /incomplete/)
})

let folder, site, page, api

beforeEach(async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-test-'))
    site = http.createServer((_request, response) => {
        response.statusCode = page == null ? 404 : 200
        response.end(page ?? '')
    })
    await new Promise(resolve => site.listen(0, '127.0.0.1', resolve))
    api = new SignedDistributionAPI(folder, `http://127.0.0.1:${site.address().port}/`, KEYS)
})

afterEach(async () => {
    await new Promise(resolve => site.close(resolve))
    fs.rmSync(folder, { recursive: true })
})

const name = async () => (await api._loadDistributionNullable())?.servers[0].name
const written = () => JSON.parse(fs.readFileSync(path.join(folder, 'distribution.json'), 'utf8')).servers[0].name

test('a newer list replaces the last one, an older one does not', async () => {
    page = list(5, 'five')
    assert.equal(await name(), 'five')
    page = list(6, 'six')
    assert.equal(await name(), 'six')
    page = list(5, 'five')
    assert.equal(await name(), 'six')
    assert.equal(written(), 'six')
})

test('the last good list is used when the new one is refused or does not arrive', async () => {
    page = list(5, 'good')
    await name()
    for (page of [list(9, 'theirs', other.privateKey), 'broken', null]) {
        fs.writeFileSync(path.join(folder, 'distribution.json'), '{"servers":[{"name":"changed"}]}')
        assert.equal(await name(), 'good')
        assert.equal(written(), 'good')
    }
})

test('without a good list there is nothing, whatever is in the folder', async () => {
    fs.writeFileSync(path.join(folder, 'distribution.json'), '{"servers":[{"name":"changed"}]}')
    fs.writeFileSync(path.join(folder, 'distribution.signed.json'), list(9, 'theirs', other.privateKey))
    page = null
    assert.equal(await name(), undefined)
})

test('a file of the right size with other content is found', async () => {
    const module = (file, hash, subModules = []) => ({ rawModule: { name: file, artifact: { SHA256: hash } }, getPath: () => path.join(folder, file), subModules })
    const hash = createHash('sha256').update('good').digest('hex')
    fs.writeFileSync(path.join(folder, 'a'), 'good')
    fs.writeFileSync(path.join(folder, 'b'), 'evil')
    const names = async modules => (await findWrongFiles(modules)).map(file => file.name)

    assert.deepEqual(await names([module('a', hash), module('a', hash.toUpperCase())]), [])
    assert.deepEqual(await names([module('a', hash, [module('b', hash)])]), ['b'])
    assert.deepEqual(await names([module('missing', hash), module('a', undefined)]), ['missing', 'a'])
})
