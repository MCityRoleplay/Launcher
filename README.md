<p align="center"><img src="./app/assets/images/SealCircle.png" width="150px" height="150px" alt="aventium softworks"></p>

# MCity Launcher

Installs and updates everything that players need for the MCity Roleplay server. Based on [Helios Launcher](https://github.com/dscalzi/HeliosLauncher) by Daniel Scalzi.

## Development

Needs Node.js 22.

```
npm ci
npm start        # opens the launcher
npm run lint
npm test
npm run dist     # builds the installer for this computer
```

Changes go in a pull request. Each one is checked and built on macOS and Windows, and nothing is published.

## The list of servers and files

The launcher reads `distribution.signed.json` from [Distribution](https://github.com/MCityRoleplay/Distribution). It is signed with a key that is not on GitHub, and `app/assets/js/signedlist.js` has the public half.

- A list that is not signed, was changed or is older than the last one is refused, and the launcher goes on with the last good one.
- Before the game starts, every file is compared with its SHA-256 in the list. If one is different, the game does not start.
- To change key, first publish a version of the launcher that accepts both the old and the new one.

## Publishing a version

1. In a pull request, raise the version with `npm version --no-git-tag-version patch`.
2. After the merge, tag that commit on `master`: `git tag v1.0.10 && git push origin v1.0.10`.
3. The *Release* workflow builds the installers and adds them to a draft release.
4. Try the installers of the draft, then publish it. From that moment the launchers of the players update themselves.
