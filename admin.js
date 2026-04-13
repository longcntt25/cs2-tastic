document.addEventListener('DOMContentLoaded', () => {
    const MASTER_KEY = 'admin123';
    let dataTree  = {};
    let scriptUrl = localStorage.getItem('cs2_tastic_script_url') || '';

    // ── Auth ──────────────────────────────────────────────
    const loginOverlay = document.getElementById('login-overlay');

    if (localStorage.getItem('cs2_admin_auth') === 'true') {
        loginOverlay.style.display = 'none';
        init();
    }

    // Allow Enter key on login input
    document.getElementById('login-key').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') attemptLogin();
    });

    document.getElementById('btn-login').addEventListener('click', attemptLogin);

    function attemptLogin() {
        const val = document.getElementById('login-key').value;
        if (val === MASTER_KEY) {
            localStorage.setItem('cs2_admin_auth', 'true');
            loginOverlay.style.display = 'none';
            init();
        } else {
            document.getElementById('login-key').style.borderColor = 'var(--danger)';
            setTimeout(() => document.getElementById('login-key').style.borderColor = '', 1500);
        }
    }

    // ── Init ──────────────────────────────────────────────
    function init() {
        setupEventListeners();
        if (scriptUrl) fetchAll();
        else showNoUrl();
    }

    // ── Event Listeners ───────────────────────────────────
    function setupEventListeners() {
        const settingsModal = document.getElementById('settings-modal');
        const addModal      = document.getElementById('add-modal');
        const editModal     = document.getElementById('edit-modal');

        // Open/close settings
        document.getElementById('btn-open-settings').addEventListener('click', () => {
            document.getElementById('script-url').value = scriptUrl;
            settingsModal.classList.add('open');
        });

        // Generic close: any .close-modal button closes its parent modal-overlay
        document.querySelectorAll('.close-modal').forEach(btn => {
            btn.addEventListener('click', () => {
                btn.closest('.modal-overlay').classList.remove('open');
            });
        });

        // Click on overlay backdrop closes it
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) overlay.classList.remove('open');
            });
        });

        // ESC closes topmost open modal
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
            }
        });

        // Open add modal
        document.getElementById('btn-add-toggle').addEventListener('click', () => {
            addModal.classList.add('open');
        });

        // Save settings
        document.getElementById('btn-save-settings').addEventListener('click', () => {
            const val = document.getElementById('script-url').value.trim();
            if (!val) return;
            localStorage.setItem('cs2_tastic_script_url', val);
            scriptUrl = val;
            settingsModal.classList.remove('open');
            fetchAll();
        });

        // Add form submit
        document.getElementById('add-lineup-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = {
                action: 'add',
                key: MASTER_KEY,
                data: {
                    Map:         document.getElementById('new-map').value.trim(),
                    Side:        document.getElementById('new-side').value,
                    Site:        document.getElementById('new-site').value.trim(),
                    Name:        document.getElementById('new-name').value.trim(),
                    YouTubeLink: document.getElementById('new-url').value.trim()
                }
            };
            const ok = await callApi(payload, addModal.querySelector('button[type="submit"]'));
            if (ok) {
                addModal.classList.remove('open');
                e.target.reset();
                await fetchAll();
            }
        });

        // Edit form submit
        document.getElementById('edit-lineup-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = {
                action: 'update',
                key: MASTER_KEY,
                data: {
                    ID:          document.getElementById('edit-id').value,
                    Map:         document.getElementById('edit-map').value.trim(),
                    Side:        document.getElementById('edit-side').value,
                    Site:        document.getElementById('edit-site').value.trim(),
                    Name:        document.getElementById('edit-name').value.trim(),
                    YouTubeLink: document.getElementById('edit-url').value.trim()
                }
            };
            const ok = await callApi(payload, editModal.querySelector('button[type="submit"]'));
            if (ok) {
                editModal.classList.remove('open');
                await fetchAll();
            }
        });

        // Delete
        document.getElementById('btn-delete').addEventListener('click', async () => {
            if (!confirm('Permanently delete this lineup? This cannot be undone.')) return;
            const payload = {
                action: 'delete',
                key: MASTER_KEY,
                data: { ID: document.getElementById('edit-id').value }
            };
            const ok = await callApi(payload, document.getElementById('btn-delete'));
            if (ok) {
                document.getElementById('edit-modal').classList.remove('open');
                await fetchAll();
            }
        });
    }

    // ── API call ──────────────────────────────────────────
    async function callApi(payload, btn) {
        if (!scriptUrl) { alert('API URL not set. Open API Settings first.'); return false; }

        const origText = btn.textContent;
        btn.textContent = '...';
        btn.disabled = true;

        try {
            // Using no-cors because Apps Script does not set CORS headers on POST
            // We treat the opaque response as a success indicator
            await fetch(scriptUrl, {
                method: 'POST',
                mode: 'no-cors',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            return true;
        } catch (err) {
            alert('Network error. Check your connection and try again.');
            btn.textContent = origText;
            btn.disabled = false;
            return false;
        }
    }

    // ── Fetch data ────────────────────────────────────────
    async function fetchAll() {
        const nav = document.getElementById('nav-tree');
        nav.innerHTML = `<div style="padding:8px 12px; color:var(--text-muted); font-size:0.78rem;">Syncing...</div>`;
        try {
            const res  = await fetch(scriptUrl + '?t=' + Date.now());
            const data = await res.json();
            process(data);
        } catch (e) {
            nav.innerHTML = `<div style="padding:8px 12px; color:var(--danger); font-size:0.78rem;">Connection error.</div>`;
        }
    }

    // ── Build data tree ───────────────────────────────────
    function process(data) {
        dataTree = {};
        data.forEach(item => {
            if (!item.Map || !item.Name) return; // skip blank rows
            const m  = item.Map.trim();
            const s  = (item.Side  || 'General').trim();
            const si = (item.Site  || 'General').trim();
            if (!dataTree[m])        dataTree[m]        = {};
            if (!dataTree[m][s])     dataTree[m][s]     = {};
            if (!dataTree[m][s][si]) dataTree[m][s][si] = [];
            dataTree[m][s][si].push(item);
        });
        renderNav();
        if (Object.keys(dataTree).length === 0) showNoData();
        else renderOverview();
    }

    // ── Sidebar nav ───────────────────────────────────────
    function renderNav() {
        const nav = document.getElementById('nav-tree');
        nav.innerHTML = '';
        Object.keys(dataTree).sort().forEach(map => {
            // Map label
            const mapBtn = makeNavBtn(`🗺 ${map}`, () => {
                setActive(mapBtn);
                renderOverview();
            });
            nav.appendChild(wrap(mapBtn));

            // Side · Site sub-links
            Object.keys(dataTree[map]).sort().forEach(side => {
                Object.keys(dataTree[map][side]).sort().forEach(site => {
                    const count = dataTree[map][side][site].length;
                    const siteCap = site.charAt(0).toUpperCase() + site.slice(1);
                    const tagClass = side.includes('CT') ? 'tag-ct' : 'tag-t';
                    const shortSide = side.replace(' Side', '');
                    const sub = makeNavBtn(
                        `<span class="tree-branch">└</span> <span class="tag ${tagClass}">${shortSide}</span> <span style="flex:1;">${siteCap}</span> <span class="count-badge">${count}</span>`,
                        () => { setActive(sub); renderGrid(dataTree[map][side][site], `${map} / ${side} / ${siteCap}`); }
                    );
                    sub.classList.add('nav-sub-link');
                    nav.appendChild(wrap(sub));
                });
            });
        });
    }

    function makeNavBtn(htmlText, fn) {
        const b = document.createElement('button');
        b.className = 'nav-link';
        b.innerHTML = htmlText;
        b.addEventListener('click', fn);
        return b;
    }

    function wrap(el) {
        const d = document.createElement('div');
        d.className = 'nav-item';
        d.appendChild(el);
        return d;
    }

    function setActive(el) {
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        el.classList.add('active');
    }

    // ── Overview: show all lineups ─────────────────────────
    function renderOverview() {
        document.getElementById('current-path').textContent = 'All Lineups';
        const all = [];
        Object.values(dataTree).forEach(sides =>
            Object.values(sides).forEach(sites =>
                Object.values(sites).forEach(list => all.push(...list))
            )
        );
        renderGrid(all, 'All Lineups');
    }

    // ── Admin lineup grid ─────────────────────────────────
    function renderGrid(lineups, label) {
        document.getElementById('current-path').textContent = label;
        const grid = document.getElementById('video-grid');
        grid.innerHTML = '';

        lineups.forEach(item => {
            const vId  = extractId(item.YouTubeLink || '');
            const side = item.Side || '';
            const card = document.createElement('div');
            card.className = 'card';
            card.innerHTML = `
                <div class="card-thumb">
                    <img src="${vId ? `https://img.youtube.com/vi/${vId}/mqdefault.jpg` : 'https://placehold.co/320x180/1a1d21/64748b?text=No+Video'}" alt="${item.Name || ''}">
                </div>
                <div class="card-info">
                    <span class="tag ${side.includes('CT') ? 'tag-ct' : 'tag-t'}">${side}</span>
                    <h3 class="card-title">${item.Name || 'Unnamed'}</h3>
                    <p class="card-site">${item.Map || ''} · ${item.Site || ''}</p>
                    <button class="card-edit-btn">Edit</button>
                </div>
            `;
            card.querySelector('.card-edit-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                openEdit(item);
            });
            grid.appendChild(card);
        });
    }

    // ── Open edit form ─────────────────────────────────────
    function openEdit(item) {
        document.getElementById('edit-id').value   = item.ID   || '';
        document.getElementById('edit-map').value  = item.Map  || '';
        document.getElementById('edit-name').value = item.Name || '';
        document.getElementById('edit-site').value = item.Site || '';
        document.getElementById('edit-url').value  = item.YouTubeLink || '';

        // Match select option correctly (case-insensitive)
        const sideSelect = document.getElementById('edit-side');
        const sideVal    = (item.Side || '').trim();
        Array.from(sideSelect.options).forEach(opt => {
            opt.selected = opt.value.toLowerCase() === sideVal.toLowerCase();
        });

        document.getElementById('edit-modal').classList.add('open');
    }

    // ── Helpers ───────────────────────────────────────────
    function extractId(url) {
        if (!url) return '';
        const m = url.match(/(?:youtu\.be\/|v\/|embed\/|shorts\/|watch\?v=|&v=)([^#&?]{11})/);
        return m ? m[1] : '';
    }

    function showNoUrl() {
        document.getElementById('video-grid').innerHTML = `
            <div style="grid-column:1/-1; text-align:center; padding:80px 24px;">
                <p style="color:var(--text-muted); font-size:0.875rem;">
                    No API configured. Click <strong>API Settings</strong> to get started.
                </p>
            </div>`;
    }

    function showNoData() {
        document.getElementById('video-grid').innerHTML = `
            <div style="grid-column:1/-1; text-align:center; padding:80px 24px;">
                <p style="color:var(--text-muted); font-size:0.875rem;">
                    Sheet is empty. Click <strong>+ Add Lineup</strong> to create the first entry.
                </p>
            </div>`;
    }
});
