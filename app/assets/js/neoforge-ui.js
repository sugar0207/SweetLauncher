// app/assets/js/neoforge-ui.js

// Lightweight UI to create a NeoForge instance from within SweetLauncher.

const { LoggerUtil } = require('helios-core')
const { createNeoForgeInstance, detectFromModrinth, detectFromCurseForge } = require('./assets/js/neoforge')

const loggerNeoUI = LoggerUtil.getLogger('NeoForgeUI')

function makeModal() {
    if (document.getElementById('neoForgeModal')) return
    const modal = document.createElement('div')
    modal.id = 'neoForgeModal'
    modal.style.position = 'fixed'
    modal.style.top = '0'
    modal.style.left = '0'
    modal.style.right = '0'
    modal.style.bottom = '0'
    modal.style.zIndex = '9999'
    modal.style.background = 'rgba(0,0,0,0.6)'
    modal.style.display = 'none'

    const inner = document.createElement('div')
    inner.style.width = '520px'
    inner.style.margin = '60px auto'
    inner.style.background = '#1e1e1e'
    inner.style.color = '#fff'
    inner.style.padding = '20px'
    inner.style.borderRadius = '8px'
    inner.style.boxShadow = '0 2px 12px rgba(0,0,0,0.6)'
    inner.innerHTML = `
        <h2 style="margin-top:0">Create NeoForge Instance</h2>
        <div style="display:flex;gap:12px;margin-bottom:8px;align-items:center;">
          <label style="width:120px">Name</label>
          <input id="neoName" placeholder="Sweet instance" style="flex:1;padding:6px;background:#2a2a2a;color:#fff;border:1px solid #333" />
        </div>
        <div style="display:flex;gap:12px;margin-bottom:8px;align-items:center;">
          <label style="width:120px">Minecraft</label>
          <input id="neoMcVersion" placeholder="1.21.1" style="flex:1;padding:6px;background:#2a2a2a;color:#fff;border:1px solid #333" />
        </div>
        <div style="display:flex;gap:12px;margin-bottom:8px;align-items:center;">
          <label style="width:120px">NeoForge</label>
          <input id="neoVersion" placeholder="21.1.0" style="flex:1;padding:6px;background:#2a2a2a;color:#fff;border:1px solid #333" />
        </div>
        <div style="display:flex;gap:8px;margin:8px 0;align-items:center;">
          <input type="file" id="neoImportFile" accept=".json,.mrpack" />
          <button id="neoDetectBtn">Detect from Manifest</button>
        </div>
        <div id="neoMessage" style="min-height:18px;margin:8px 0;color:#ccc"></div>
        <div style="display:flex;gap:10px;justify-content:flex-end;">
          <button id="neoCancelBtn">Cancel</button>
          <button id="neoCreateBtn">Create</button>
        </div>
    `
    modal.appendChild(inner)
    document.body.appendChild(modal)

    document.getElementById('neoCancelBtn').onclick = () => { modal.style.display = 'none' }
    document.getElementById('neoCreateBtn').onclick = async () => {
        const mc = document.getElementById('neoMcVersion').value.trim()
        const neo = document.getElementById('neoVersion').value.trim()
        const name = document.getElementById('neoName').value.trim()
        const msg = document.getElementById('neoMessage')
        if (!mc || !neo) {
            msg.textContent = 'Please enter Minecraft and NeoForge versions.'
            return
        }
        msg.textContent = 'Installing NeoForge... this may take a minute.'
        try {
            const res = await createNeoForgeInstance({ name, mcVersion: mc, neoVersion: neo })
            msg.textContent = `Created at ${res.instanceRoot}. Version: ${res.meta.versionId}`
        } catch (e) {
            loggerNeoUI.error('Failed to create NeoForge instance', e)
            msg.textContent = `Failed: ${e?.message || e}`
        }
    }
    document.getElementById('neoDetectBtn').onclick = async () => {
        const f = document.getElementById('neoImportFile').files?.[0]
        const msg = document.getElementById('neoMessage')
        if (!f) { msg.textContent = 'Choose a Modrinth/CurseForge manifest file.'; return }
        try {
            const buf = await f.arrayBuffer()
            const text = new TextDecoder().decode(new Uint8Array(buf))
            let meta = null
            try { meta = detectFromModrinth(JSON.parse(text)) } catch {}
            if (!meta) try { meta = detectFromCurseForge(JSON.parse(text)) } catch {}
            if (meta?.modLoader === 'neoforge') {
                if (meta.mcVersion) document.getElementById('neoMcVersion').value = meta.mcVersion
                if (meta.loaderVersion) document.getElementById('neoVersion').value = meta.loaderVersion
                msg.textContent = `Detected NeoForge ${meta.loaderVersion} for Minecraft ${meta.mcVersion}`
            } else {
                msg.textContent = 'NeoForge not detected in manifest.'
            }
        } catch (e) {
            loggerNeoUI.warn('Detection error', e)
            msg.textContent = 'Failed to parse manifest.'
        }
    }
}

function openModal() {
    makeModal()
    const modal = document.getElementById('neoForgeModal')
    modal.style.display = 'block'
}

document.addEventListener('keydown', (e) => {
    if ((e.key === 'N' || e.key === 'n') && e.ctrlKey && e.shiftKey) {
        openModal()
    }
})

// Expose for potential button hooks elsewhere
window.__openNeoForgeModal = openModal

