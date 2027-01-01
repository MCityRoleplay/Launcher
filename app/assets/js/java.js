const fs = require('fs-extra')
const got = require('got')
const { LoggerUtil } = require('helios-core')
const { ensureJavaDirIsRoot, extractJdk, getLauncherRuntimeDir, javaExecFromRoot, validateSelectedJvm } = require('helios-core/java')
const path = require('path')
const { pipeline } = require('stream/promises')

const { sha256 } = require('./filecheck')

const logger = LoggerUtil.getLogger('Java')

const API = 'https://api.adoptium.net/v3/assets/latest'
const SYSTEMS = { win32: 'windows', darwin: 'mac', linux: 'linux' }
const ARCHITECTURES = { x64: 'x64', arm64: 'aarch64' }

const ATTEMPTS = 3
// Between one piece of a download and the next, not for the whole of it: some connections are slow.
const TIMEOUT = { lookup: 15000, connect: 15000, response: 30000, socket: 30000 }

/**
 * The Java that the launcher has installed, or null. Others on the computer are not searched for: on Windows that
 * goes through the registry and every drive, and may never end. Whoever wants another one chooses it in the settings.
 *
 * @param {string} dataDir The folder of the launcher.
 * @param {string} supported The versions that the server accepts.
 * @returns {Promise<string | null>} The Java executable, which has been tried.
 */
async function findJava(dataDir, supported) {
    const folder = getLauncherRuntimeDir(dataDir)
    await fs.ensureDir(folder)
    for (const name of await fs.readdir(folder)) {
        const java = javaExecFromRoot(path.join(folder, name))
        if (await fs.pathExists(java) && await validateSelectedJvm(ensureJavaDirIsRoot(java), supported) != null) {
            return java
        }
    }
    return null
}

/** The newest Java of a major version for this computer: only what is needed to run programs, a quarter of the full one. */
async function getLatest(major, api = API) {
    const searchParams = { vendor: 'eclipse', image_type: 'jre', os: SYSTEMS[process.platform], architecture: ARCHITECTURES[process.arch] }
    const releases = await got(`${api}/${major}/hotspot`, { searchParams, timeout: TIMEOUT }).json()
    if (releases.length === 0) {
        throw new Error(`There is no Java ${major} for ${process.platform} ${process.arch}.`)
    }
    const { name, link, size, checksum } = releases[0].binary.package
    return { name: path.basename(name), url: link, size, sha256: checksum }
}

/** Download a file, trying again if the connection drops, and refuse one that is not as expected. */
async function download({ url, size, sha256: expected }, file, onProgress, timeout = TIMEOUT) {
    for (let attempt = 1; ; attempt++) {
        try {
            const stream = got.stream(url, { timeout, retry: 0 })
            stream.on('downloadProgress', ({ transferred }) => onProgress(transferred, size))
            await pipeline(stream, fs.createWriteStream(file))
            if (await sha256(file) !== expected.toLowerCase()) {
                throw new Error(`${url} is not the expected file.`)
            }
            return
        } catch (err) {
            await fs.remove(file)
            if (attempt === ATTEMPTS) {
                throw err
            }
            logger.warn(`Download ${attempt} of ${ATTEMPTS} failed.`, err)
        }
    }
}

/**
 * Install a Java that only the launcher uses, in its own folder. It needs no permission and changes nothing else.
 *
 * @param {number} major
 * @param {string} dataDir The folder of the launcher.
 * @param {{onProgress?: (received: number, size: number) => void, onExtract?: () => void}} listeners
 * @returns {Promise<string>} The Java executable, which has been tried.
 */
async function installJava(major, dataDir, { onProgress = () => {}, onExtract = () => {} } = {}) {
    const folder = getLauncherRuntimeDir(dataDir)
    await fs.ensureDir(folder)
    const latest = await getLatest(major)
    logger.info(`Installing ${latest.name}`)
    const archive = path.join(folder, latest.name)
    await download(latest, archive, onProgress)

    onExtract()
    const java = await extractJdk(archive)
    // An error while extracting is only logged there
    if (java == null || await validateSelectedJvm(ensureJavaDirIsRoot(java), `${major}.x`) == null) {
        throw new Error(`The Java in ${latest.name} does not start.`)
    }
    return java
}

module.exports = { download, findJava, installJava }
