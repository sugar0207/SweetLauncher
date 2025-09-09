// app/assets/js/neoforge.js

// NeoForge detection and installer utilities for SweetLauncher.

const path = require('path')
const fs = require('fs-extra')
const child_process = require('child_process')

const { LoggerUtil } = require('helios-core')
const { downloadFile } = require('helios-core/dl')
const { discoverBestJvmInstallation, javaExecFromRoot, ensureJavaDirIsRoot } = require('helios-core/java')

const ConfigManager = require('./assets/js/configmanager')
const Defaults = require('./assets/js/config/defaults')

const logger = LoggerUtil.getLogger('NeoForge')

function buildInstallerUrl(neoVersion) {
    return `${Defaults.NEOFORGE_MAVEN_BASE}/${neoVersion}/neoforge-${neoVersion}-installer.jar`
}

async function ensureJava() {
    const jvm = await discoverBestJvmInstallation()
    if (!jvm) return null
    const root = ensureJavaDirIsRoot(jvm.path)
    return javaExecFromRoot(root)
}

async function downloadInstaller(neoVersion, destDir) {
    const url = buildInstallerUrl(neoVersion)
    const jarPath = path.join(destDir, `neoforge-${neoVersion}-installer.jar`)
    await fs.ensureDir(destDir)
    logger.info('Downloading NeoForge installer', url)
    await downloadFile(url, jarPath)
    return jarPath
}

async function runInstaller(javaPath, installerJar, workDir) {
    return new Promise((resolve, reject) => {
        logger.info('Running NeoForge installer', installerJar)
        const args = ['-jar', installerJar, '--installClient', workDir]
        const proc = child_process.spawn(javaPath, args, { cwd: workDir })
        proc.stdout.on('data', d => logger.info(String(d).trim()))
        proc.stderr.on('data', d => logger.warn(String(d).trim()))
        proc.on('error', err => reject(err))
        proc.on('close', code => {
            if (code === 0) return resolve()
            reject(new Error(`NeoForge installer exited with code ${code}`))
        })
    })
}

async function fallbackMerge(mcVersion, neoVersion, workDir) {
    // Minimal fallback: create a placeholder merged version json referencing vanilla.
    // Users should prefer installer. This is a last resort to allow selection.
    logger.warn('Falling back to minimal merged version.json for NeoForge')
    const versionsDir = path.join(workDir, 'versions')
    const id = `${mcVersion}-neoforge-${neoVersion}`
    const outDir = path.join(versionsDir, id)
    await fs.ensureDir(outDir)
    const versionJson = {
        id,
        inheritsFrom: mcVersion,
        time: new Date().toISOString(),
        releaseTime: new Date().toISOString(),
        type: 'release',
        mainClass: 'cpw.mods.modlauncher.Launcher',
        arguments: {
            game: [],
            jvm: []
        },
        libraries: []
    }
    const outPath = path.join(outDir, `${id}.json`)
    await fs.writeFile(outPath, JSON.stringify(versionJson, null, 2), 'utf8')
    return { id, path: outPath }
}

async function installNeoForge({ mcVersion, neoVersion, instanceRoot, preferInstaller = Defaults.NEOFORGE_PREFER_INSTALLER }) {
    logger.info(`Install request: mc=${mcVersion} neo=${neoVersion} root=${instanceRoot}`)
    const dotMinecraft = path.join(instanceRoot, '.minecraft')
    const versionsDir = path.join(dotMinecraft, 'versions')
    await fs.ensureDir(versionsDir)

    if (preferInstaller) {
        try {
            const javaPath = await ensureJava()
            if (!javaPath) throw new Error('Java not found. Install a supported Java runtime in Settings > Java.')
            const tmpDir = path.join(instanceRoot, '.tmp')
            const installerJar = await downloadInstaller(neoVersion, tmpDir)
            await runInstaller(javaPath, installerJar, dotMinecraft)
            logger.info('NeoForge installer completed successfully')
        } catch (e) {
            logger.error('NeoForge installer failed, falling back.', e)
            return await fallbackMerge(mcVersion, neoVersion, path.join(dotMinecraft))
        }
    } else {
        return await fallbackMerge(mcVersion, neoVersion, path.join(dotMinecraft))
    }

    // Find generated merged version id. NeoForge typically creates a version directory with id like mc-neoforge-neo.
    const subdirs = await fs.readdir(path.join(dotMinecraft, 'versions'))
    const match = subdirs.find(n => n.includes('-neoforge-'))
    const id = match || `${mcVersion}-neoforge-${neoVersion}`
    const outPath = path.join(dotMinecraft, 'versions', id, `${id}.json`)
    return { id, path: outPath }
}

function detectFromModrinth(manifest) {
    try {
        const deps = manifest?.dependencies || manifest?.depends || manifest?.project?.dependencies
        let loaderVersion = null
        let mcVersion = manifest?.game || manifest?.gameVersions?.[0]
        if (deps) {
            const neo = deps.neoforge || deps.NeoForge || deps['neo-forge']
            if (neo) loaderVersion = typeof neo === 'string' ? neo : neo.version || neo[0]
        }
        if (loaderVersion) {
            return { modLoader: 'neoforge', loaderVersion, mcVersion }
        }
        return null
    } catch (e) {
        logger.warn('Modrinth manifest detection failed', e)
        return null
    }
}

function detectFromCurseForge(manifest) {
    try {
        const modLoaders = manifest?.minecraft?.modLoaders || manifest?.manifest?.minecraft?.modLoaders
        const mcVersion = manifest?.minecraft?.version || manifest?.manifest?.minecraft?.version
        if (Array.isArray(modLoaders)) {
            const neo = modLoaders.find(m => typeof m?.id === 'string' && m.id.startsWith('neoforge-'))
            if (neo) {
                const loaderVersion = neo.id.replace('neoforge-', '')
                return { modLoader: 'neoforge', loaderVersion, mcVersion }
            }
        }
        return null
    } catch (e) {
        logger.warn('CurseForge manifest detection failed', e)
        return null
    }
}

async function createNeoForgeInstance({ name, mcVersion, neoVersion }) {
    const baseDir = ConfigManager.getInstanceDirectory()
    const instanceId = `${mcVersion}-neoforge-${neoVersion}`
    const instanceRoot = path.join(baseDir, instanceId)
    await fs.ensureDir(instanceRoot)
    const result = await installNeoForge({ mcVersion, neoVersion, instanceRoot })
    const meta = {
        name: name || instanceId,
        modLoader: 'neoforge',
        loaderVersion: neoVersion,
        mcVersion,
        versionId: result?.id || instanceId,
        createdAt: new Date().toISOString()
    }
    await fs.writeFile(path.join(instanceRoot, 'instance.json'), JSON.stringify(meta, null, 2), 'utf8')
    return { instanceRoot, meta }
}

module.exports = {
    detectFromModrinth,
    detectFromCurseForge,
    installNeoForge,
    createNeoForgeInstance
}

