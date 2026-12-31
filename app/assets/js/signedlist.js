/**
 * The list of servers and files, signed by whoever prepares it. The launcher installs only what a signed list names.
 *
 * It is one JSON file with two texts in base64:
 *   payload    { "issued": <seconds since 1970>, "distribution": <the distribution index> }
 *   signature  Ed25519, over CONTEXT followed by the payload
 *
 * The list and its signature are in one file, so that a download can never pair a new list with an old signature.
 */
const { createPublicKey, verify } = require('crypto')

/** What is signed starts with this, so that a signature made for something else is never good for a list. */
const CONTEXT = 'MCity distribution list 1\n'

/** Public keys whose lists are accepted. To change key, a version of the launcher has to know both. */
const PUBLIC_KEYS = [
    'MCowBQYDK2VwAyEABeO2iHMJBthYB5FcVHmItKTiMY8cL1NV21Ide5kJFUE='
]

/** A list that must not be used. The message says why. */
class ListError extends Error {}

/**
 * Open a signed list.
 *
 * @param {string} text The file.
 * @param {string[]} keys The accepted public keys, in base64 (SPKI, DER).
 * @returns {{issued: number, distribution: object}} What was signed.
 * @throws {ListError} If it is not signed with one of the keys, or cannot be read.
 */
function openList(text, keys = PUBLIC_KEYS) {
    let file
    try {
        file = JSON.parse(text)
    } catch (_err) {
        throw new ListError('The list is not JSON.')
    }
    if (typeof file?.payload !== 'string' || typeof file?.signature !== 'string') {
        throw new ListError('The list is not signed.')
    }

    const payload = Buffer.from(file.payload, 'base64')
    const signed = Buffer.concat([Buffer.from(CONTEXT), payload])
    const signature = Buffer.from(file.signature, 'base64')
    const good = keys.some(key => verify(null, signed, createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }), signature))
    if (!good) {
        throw new ListError('The signature of the list is wrong.')
    }

    const { issued, distribution } = JSON.parse(payload.toString('utf8'))
    if (!Number.isSafeInteger(issued) || !Array.isArray(distribution?.servers)) {
        throw new ListError('The list is signed, but incomplete.')
    }
    return { issued, distribution }
}

module.exports = { CONTEXT, PUBLIC_KEYS, ListError, openList }
