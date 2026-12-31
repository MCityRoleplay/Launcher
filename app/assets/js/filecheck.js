const { createHash } = require('crypto')
const fs = require('fs')
const { pipeline } = require('stream/promises')

/** The SHA-256 of a file, or null if there is no file. */
async function sha256(file) {
    const hash = createHash('sha256')
    try {
        await pipeline(fs.createReadStream(file), hash)
    } catch (err) {
        if (err.code === 'ENOENT') {
            return null
        }
        throw err
    }
    return hash.digest('hex')
}

/**
 * Compare every file of a server with the SHA-256 that the list gives for it.
 *
 * @param {import('helios-core/common').HeliosModule[]} modules The modules of the server.
 * @returns {Promise<{name: string, path: string}[]>} Files that are missing, different, or without a SHA-256 in the list.
 */
async function findWrongFiles(modules) {
    const wrong = []
    for (const module of modules) {
        const expected = module.rawModule.artifact.SHA256
        if (typeof expected !== 'string' || await sha256(module.getPath()) !== expected.toLowerCase()) {
            wrong.push({ name: module.rawModule.name, path: module.getPath() })
        }
        wrong.push(...await findWrongFiles(module.subModules))
    }
    return wrong
}

module.exports = { findWrongFiles, sha256 }
