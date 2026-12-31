const AdmZip = require('adm-zip')
const { spawn } = require('child_process')
const fs = require('fs-extra')
const { LoggerUtil } = require('helios-core')
const { MavenUtil } = require('helios-core/common')
const path = require('path')

const { sha256 } = require('./filecheck')

const logger = LoggerUtil.getLogger('NeoForge')

/**
 * The NeoForge installer among the modules of a server, or undefined if the server does not use NeoForge.
 *
 * @param {import('helios-core/common').HeliosServer} server
 */
function findInstaller(server) {
    return server.modules.find(({ rawModule: { id } }) => /^net\.neoforged:neoforge:[^:]+:installer$/.test(id.replace(/@jar$/, '')))
}

/** The files that the installer makes from those of Minecraft, relative to the libraries. */
function getMadeFiles(installer) {
    const { data } = JSON.parse(new AdmZip(installer).readAsText('install_profile.json'))
    return Object.values(data)
        .map(({ client }) => /^\[(.+)\]$/.exec(client)?.[1])
        .filter(id => id != null)
        .map(id => MavenUtil.mavenIdentifierAsPath(id))
}

/** Run the installer without a window. It uses the files of Minecraft and the libraries that are already there. */
function runInstaller(java, installer, commonDir) {
    return new Promise((resolve, reject) => {
        const child = spawn(java, ['-Djava.awt.headless=true', '-jar', installer, '--installClient', commonDir], { cwd: path.dirname(installer) })
        for (const stream of [child.stdout, child.stderr]) {
            stream.setEncoding('utf8')
            stream.on('data', text => text.trim().split('\n').forEach(line => logger.info(line)))
        }
        child.on('error', reject)
        child.on('close', code => code === 0 ? resolve() : reject(new Error(`The NeoForge installer ended with code ${code}.`)))
    })
}

/**
 * Prepare the files that NeoForge makes from those of Minecraft. They cannot be distributed, so each computer makes its
 * own with the official installer, the first time and whenever one of them is not as it was made.
 *
 * Call it only after checking the installer: it is a program, and this runs it.
 *
 * @param {string} installer The path of the installer.
 * @param {string} commonDir The folder with "libraries" and "versions".
 * @param {string} java The Java executable.
 * @param {() => Promise<void>} [run] Runs the installer.
 * @returns {Promise<boolean>} True if the installer ran, false if everything was already there.
 */
async function prepareNeoForge(installer, commonDir, java, run = () => runInstaller(java, installer, commonDir)) {
    const recordPath = `${installer}.made.json`
    const files = getMadeFiles(installer)
    const describe = async () => {
        const made = { installer: await sha256(installer) }
        for (const file of files) {
            made[file] = await sha256(path.join(commonDir, 'libraries', file))
        }
        return made
    }

    const record = await fs.readJson(recordPath).catch(() => null)
    if (record != null && JSON.stringify(record) === JSON.stringify(await describe())) {
        return false
    }

    logger.info('Preparing the files of NeoForge.')
    await fs.remove(recordPath)
    // Those that are there would be kept as they are, even if they are wrong.
    await Promise.all(files.map(file => fs.remove(path.join(commonDir, 'libraries', file))))
    // The installer refuses a folder where the launcher of Minecraft has never been.
    const profiles = path.join(commonDir, 'launcher_profiles.json')
    if (!await fs.pathExists(profiles)) {
        await fs.outputJson(profiles, { profiles: {} })
    }
    await run()

    const made = await describe()
    if (!files.some(file => made[file] != null)) {
        throw new Error('The NeoForge installer made nothing.')
    }
    await fs.writeJson(recordPath, made)
    return true
}

module.exports = { findInstaller, prepareNeoForge }
