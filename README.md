<p align="center"><img src="./app/assets/images/SealCircle.png" width="150px" height="150px" alt="aventium softworks"></p>

# MCity Launcher

Installs and updates everything that players need for the MCity Roleplay server. Based on [Helios Launcher](https://github.com/dscalzi/HeliosLauncher) by Daniel Scalzi.

## Development

Needs Node.js 22.

```
npm ci
npm start        # opens the launcher
npm run lint
npm run dist     # builds the installer for this computer
```

Changes go in a pull request. Each one is checked and built on macOS and Windows, and nothing is published.

## Publishing a version

1. In a pull request, raise the version with `npm version --no-git-tag-version patch`.
2. After the merge, tag that commit on `master`: `git tag v1.0.10 && git push origin v1.0.10`.
3. The *Release* workflow builds the installers and adds them to a draft release.
4. Try the installers of the draft, then publish it. From that moment the launchers of the players update themselves.
