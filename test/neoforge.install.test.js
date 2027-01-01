const assert = require('assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test } = require('node:test')

const { sha256 } = require('../app/assets/js/filecheck')
const { findJava, installJava } = require('../app/assets/js/java')
const { prepareNeoForge } = require('../app/assets/js/neoforge')

const VERSION = '21.1.269'
const SHA256 = '055acc0e97ab089923f47359a3d1395e11a5e571fe152ace0af1f27745d3696c'

// It downloads about 150 MB, so elsewhere it runs only when asked: CI=true npm test
const skip = !process.env.CI && 'only with CI=true'

test('in an empty folder the launcher installs Java, and with it NeoForge, only once', { skip, timeout: 900000 }, async () => {
    // A space and an accent, as in the names of many users
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher test è '))
    try {
        assert.equal(await findJava(folder, '21.x'), null)
        const sizes = []
        const java = await installJava(21, folder, { onProgress: (received, size) => sizes.push([received, size]) })
        assert.deepEqual(new Set(sizes.at(-1)).size, 1)
        assert.ok(java.startsWith(folder))
        assert.equal(await findJava(folder, '21.x'), java)
        assert.equal(await findJava(folder, '17.x'), null)

        const installer = path.join(folder, `libraries/net/neoforged/neoforge/${VERSION}/neoforge-${VERSION}-installer.jar`)
        const response = await fetch(`https://maven.neoforged.net/releases/net/neoforged/neoforge/${VERSION}/neoforge-${VERSION}-installer.jar`)
        fs.mkdirSync(path.dirname(installer), { recursive: true })
        fs.writeFileSync(installer, Buffer.from(await response.arrayBuffer()))
        assert.equal(await sha256(installer), SHA256)

        assert.equal(await prepareNeoForge(installer, folder, java), true)
        assert.ok(fs.existsSync(path.join(folder, `libraries/net/neoforged/neoforge/${VERSION}/neoforge-${VERSION}-client.jar`)))
        assert.ok(fs.existsSync(path.join(folder, `versions/neoforge-${VERSION}/neoforge-${VERSION}.json`)))
        assert.equal(await prepareNeoForge(installer, folder, java), false)
    } finally {
        fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 })
    }
})
