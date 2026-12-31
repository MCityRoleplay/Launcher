const { DistributionAPI } = require('helios-core/common')
const { LoggerUtil } = require('helios-core')
const fs = require('fs-extra')
const got = require('got')
const path = require('path')

const { ListError, openList } = require('./signedlist')

const logger = LoggerUtil.getLogger('SignedDistribution')

/**
 * Reads the list of servers only if it is signed, and never goes back to one that is older than the last.
 *
 * The last good list stays in the launcher's folder, still signed. It is used when there is no connection, and when the
 * one that arrives is refused. The copy that is not signed, distribution.json, is written again each time from the
 * signed one: the process that downloads the files reads it.
 */
class SignedDistributionAPI extends DistributionAPI {

    /**
     * @param {string} launcherDirectory Where the last list is kept.
     * @param {string} remoteUrl The address of the signed list.
     * @param {string[]} [keys] The accepted public keys, if they are not those of the launcher.
     */
    constructor(launcherDirectory, remoteUrl, keys) {
        // The other two folders are set by the preloader.
        super(launcherDirectory, null, null, remoteUrl, false)
        this.keys = keys
        this.signedPath = path.resolve(launcherDirectory, 'distribution.signed.json')
    }

    async _loadDistributionNullable() {
        if (this.devMode) {
            return super._loadDistributionNullable()
        }
        const saved = await this.readSaved()
        const list = await this.readRemote(saved) ?? saved
        if (list == null) {
            return null
        }
        await this.writeDistributionToDisk(list.distribution)
        return list.distribution
    }

    /** The last good list, or null. */
    async readSaved() {
        try {
            return openList(await fs.readFile(this.signedPath, 'utf8'), this.keys)
        } catch (err) {
            if (err.code !== 'ENOENT') {
                logger.warn(`The saved list cannot be used. ${err.message}`)
            }
            return null
        }
    }

    /** The list on the site, or null if it does not arrive or is refused. A good one is saved. */
    async readRemote(saved) {
        try {
            const text = await got.get(this.remoteUrl, { timeout: 20000 }).text()
            const list = openList(text, this.keys)
            if (saved != null && list.issued < saved.issued) {
                throw new ListError('The list is older than the last one.')
            }
            await fs.outputFile(this.signedPath, text)
            return list
        } catch (err) {
            if (err instanceof ListError) {
                logger.error(`Refused the list from ${this.remoteUrl}. ${err.message}`)
            } else {
                logger.warn(`The list did not arrive. ${err.message}`)
            }
            return null
        }
    }
}

exports.SignedDistributionAPI = SignedDistributionAPI
