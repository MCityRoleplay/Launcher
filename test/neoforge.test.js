const AdmZip = require('adm-zip')
const assert = require('assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { afterEach, beforeEach, test } = require('node:test')

const { findInstaller, prepareNeoForge } = require('../app/assets/js/neoforge')

let folder, installer, game, runs

const write = (file, text) => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, text)
}

/** What the installer does: it keeps what it finds, and makes the rest. */
const run = async () => {
    runs++
    if (!fs.existsSync(game)) {
        write(game, 'made')
    }
}

beforeEach(() => {
    runs = 0
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-test-'))
    game = path.join(folder, 'libraries/net/neoforged/neoforge/1/neoforge-1-client.jar')
    installer = path.join(folder, 'libraries/net/neoforged/neoforge/1/neoforge-1-installer.jar')
    const zip = new AdmZip()
    zip.addFile('install_profile.json', Buffer.from(JSON.stringify({
        data: {
            PATCHED: { client: '[net.neoforged:neoforge:1:client]', server: '[net.neoforged:neoforge:1:server]' },
            MAPPINGS: { client: '[net.neoforged:neoform:1:mappings@txt]' },
            BINPATCH: { client: '/data/client.lzma' }
        }
    })))
    write(installer, zip.toBuffer())
})

afterEach(() => fs.rmSync(folder, { recursive: true }))

test('the installer runs only the first time', async () => {
    assert.equal(await prepareNeoForge(installer, folder, 'java', run), true)
    assert.equal(await prepareNeoForge(installer, folder, 'java', run), false)
    assert.equal(runs, 1)
})

test('a file that has changed or is missing is made again', async () => {
    await prepareNeoForge(installer, folder, 'java', run)
    write(game, 'evil')
    assert.equal(await prepareNeoForge(installer, folder, 'java', run), true)
    assert.equal(fs.readFileSync(game, 'utf8'), 'made')
    fs.rmSync(game)
    assert.equal(await prepareNeoForge(installer, folder, 'java', run), true)
})

test('an installer that fails or makes nothing is an error, and it runs again the next time', async () => {
    await assert.rejects(prepareNeoForge(installer, folder, 'java', async () => {}), /made nothing/)
    await assert.rejects(prepareNeoForge(installer, folder, 'java', async () => {
        await run()
        throw new Error('no space')
    }), /no space/)
    assert.equal(await prepareNeoForge(installer, folder, 'java', run), true)
})

test('only the installer of NeoForge is one', () => {
    const module = id => ({ rawModule: { id } })
    const good = module('net.neoforged:neoforge:21.1.269:installer')
    assert.equal(findInstaller({ modules: [module('a:b:1@jar'), good] }), good)
    assert.equal(findInstaller({ modules: [module('net.minecraftforge:lowcodelanguage:1.20.1-47.4.10'), module('net.neoforged:neoforge:21.1.269:client')] }), undefined)
})
