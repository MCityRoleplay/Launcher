const assert = require('assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test } = require('node:test')

const { sha256 } = require('../app/assets/js/filecheck')
const { prepareNeoForge } = require('../app/assets/js/neoforge')

const VERSION = '21.1.269'
const SHA256 = '055acc0e97ab089923f47359a3d1395e11a5e571fe152ace0af1f27745d3696c'

// The computers of GitHub say where their Java 21 is. Elsewhere this is skipped: it downloads about 100 MB.
const java = process.env.JAVA_HOME_21_X64 ?? process.env.JAVA_HOME_21_arm64

test('the real installer prepares NeoForge in an empty folder, only once', { skip: java == null && 'no JAVA_HOME_21_X64', timeout: 600000 }, async () => {
    // A space and an accent, as in the names of many users
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher test è '))
    try {
        const installer = path.join(folder, `libraries/net/neoforged/neoforge/${VERSION}/neoforge-${VERSION}-installer.jar`)
        const response = await fetch(`https://maven.neoforged.net/releases/net/neoforged/neoforge/${VERSION}/neoforge-${VERSION}-installer.jar`)
        fs.mkdirSync(path.dirname(installer), { recursive: true })
        fs.writeFileSync(installer, Buffer.from(await response.arrayBuffer()))
        assert.equal(await sha256(installer), SHA256)

        // On Windows the launcher uses the Java that opens no window
        const executable = path.join(java, 'bin', process.platform === 'win32' ? 'javaw.exe' : 'java')
        assert.equal(await prepareNeoForge(installer, folder, executable), true)
        assert.ok(fs.existsSync(path.join(folder, `libraries/net/neoforged/neoforge/${VERSION}/neoforge-${VERSION}-client.jar`)))
        assert.ok(fs.existsSync(path.join(folder, `versions/neoforge-${VERSION}/neoforge-${VERSION}.json`)))
        assert.equal(await prepareNeoForge(installer, folder, executable), false)
    } finally {
        fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 })
    }
})
