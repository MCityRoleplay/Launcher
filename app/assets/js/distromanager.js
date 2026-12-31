const ConfigManager = require('./configmanager')
const { SignedDistributionAPI } = require('./signeddistribution')

exports.REMOTE_DISTRO_URL = 'https://mcityroleplay.github.io/Distribution/distribution.signed.json'

exports.DistroAPI = new SignedDistributionAPI(ConfigManager.getLauncherDirectory(), exports.REMOTE_DISTRO_URL)
