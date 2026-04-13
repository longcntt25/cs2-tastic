document.addEventListener('DOMContentLoaded', () => {
    let dataTree = {};
    const scriptUrl = localStorage.getItem('cs2_tastic_script_url') || '';

    const navTree    = document.getElementById('nav-tree');
    const videoGrid  = document.getElementById('video-grid');
    const videoModal = document.getElementById('video-modal');
    const modalInner = document.getElementById('video-modal-inner');
    const player     = document.getElementById('player-container');
    const closeBtn   = document.getElementById('close-modal');

    // ── Close modal ──────────────────────────────────────
    function closeModal() {
        videoModal.classList.remove('open');
        player.innerHTML = '';
        player.className = '';
        modalInner.className = 'video-modal-inner';
    }

    closeBtn.addEventListener('click', closeModal);

    // Click on backdrop (outside video box) also closes
    videoModal.addEventListener('click', (e) => {
        if (e.target === videoModal) closeModal();
    });

    // ESC key closes modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
    });

    // ── Boot ──────────────────────────────────────────────
    if (scriptUrl) fetchAll();
    else showWelcome();

    // ── Data fetch ───────────────────────────────────────
    async function fetchAll() {
        navTree.innerHTML = `<div style="padding:8px 12px; color:var(--text-muted); font-size:0.78rem;">Syncing...</div>`;
        try {
            const res  = await fetch(scriptUrl + '?t=' + Date.now()); // cache-bust
            const data = await res.json();
            process(data);
        } catch (e) {
            navTree.innerHTML = `<div style="padding:8px 12px; color:var(--danger); font-size:0.78rem;">API Error — check Admin settings.</div>`;
        }
    }

    // ── Build data tree ───────────────────────────────────
    function process(data) {
        dataTree = {};
        data.forEach(item => {
            // Skip rows that have no meaningful content
            if (!item.Map && !item.Name) return;
            // Skip rows whose ID looks corrupted (used as Map)
            if (!item.Map) return;

            const m  = item.Map.trim();
            const s  = (item.Side  || 'General').trim();
            const si = (item.Site  || 'General').trim();

            if (!dataTree[m])         dataTree[m]       = {};
            if (!dataTree[m][s])      dataTree[m][s]    = {};
            if (!dataTree[m][s][si])  dataTree[m][s][si] = [];
            dataTree[m][s][si].push(item);
        });

        if (Object.keys(dataTree).length === 0) { showWelcome(); return; }
        renderNav();
        renderMaps();
    }

    // ── Sidebar nav ───────────────────────────────────────
    function renderNav() {
        navTree.innerHTML = '';
        Object.keys(dataTree).sort().forEach(map => {
            // Map heading link
            const mapEl = createNavLink(`🗺 ${map}`, () => {
                setActive(mapEl);
                renderMaps(); // go back to map selection view
            });
            navTree.appendChild(wrapNavItem(mapEl));

            // Side → Site links
            Object.keys(dataTree[map]).sort().forEach(side => {
                Object.keys(dataTree[map][side]).sort().forEach(site => {
                    const count = dataTree[map][side][site].length;
                    const siteCap = site.charAt(0).toUpperCase() + site.slice(1);
                    const tagClass = side.includes('CT') ? 'tag-ct' : 'tag-t';
                    const shortSide = side.replace(' Side', '');
                    const sub = createNavLink(
                        `<span class="tree-branch">└</span> <span class="tag ${tagClass}">${shortSide}</span> <span style="flex:1;">${siteCap}</span> <span class="count-badge">${count}</span>`,
                        () => { setActive(sub); renderGrid(dataTree[map][side][site], `${map} / ${side} / ${siteCap}`); }
                    );
                    sub.classList.add('nav-sub-link');
                    navTree.appendChild(wrapNavItem(sub));
                });
            });
        });
    }

    function createNavLink(htmlText, onClick) {
        const a = document.createElement('button');
        a.className = 'nav-link';
        a.innerHTML = htmlText;
        a.addEventListener('click', onClick);
        return a;
    }

    function wrapNavItem(el) {
        const div = document.createElement('div');
        div.className = 'nav-item';
        div.appendChild(el);
        return div;
    }

    function setActive(el) {
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        el.classList.add('active');
    }

    // ── Map selection view ────────────────────────────────
    function renderMaps() {
        document.getElementById('current-path').textContent = 'Select Map';
        const statsEl = document.getElementById('stats-info');
        if (statsEl) statsEl.textContent = `${Object.keys(dataTree).length} maps`;
        videoGrid.innerHTML = '';

        Object.keys(dataTree).sort().forEach(map => {
            const total = countLineups(dataTree[map]);
            const card  = document.createElement('div');
            card.className = 'map-card';
            card.innerHTML = `
                <img
                    src="https://raw.githubusercontent.com/SteamDatabase/SteamGame-CounterStrike2/main/game/csgo/pak01_dir/resource/overviews/${map.toLowerCase()}_radar.png"
                    onerror="this.src='https://placehold.co/600x400/1a1d21/64748b?text=${encodeURIComponent(map)}'"
                    alt="${map}">
                <div class="map-card-text">
                    <h3>${map}</h3>
                    <p>${total} lineup${total !== 1 ? 's' : ''}</p>
                </div>
            `;
            card.addEventListener('click', () => {
                // Show all lineups for this map, flattened
                const all = [];
                Object.values(dataTree[map]).forEach(sides =>
                    Object.values(sides).forEach(list => all.push(...list))
                );
                renderGrid(all, map);
            });
            videoGrid.appendChild(card);
        });
    }

    // ── Lineup grid view ──────────────────────────────────
    function renderGrid(lineups, label) {
        document.getElementById('current-path').textContent = label;
        const statsEl = document.getElementById('stats-info');
        if (statsEl) statsEl.textContent = `${lineups.length} lineup${lineups.length !== 1 ? 's' : ''}`;
        videoGrid.innerHTML = '';

        lineups.forEach(item => {
            const vId  = extractId(item.YouTubeLink || '');
            const side = item.Side || '';
            const card = document.createElement('div');
            card.className = 'card';
            card.innerHTML = `
                <div class="card-thumb">
                    <img
                        src="${vId ? `https://img.youtube.com/vi/${vId}/mqdefault.jpg` : 'https://placehold.co/320x180/1a1d21/64748b?text=No+Video'}"
                        alt="${item.Name || ''}">
                    <div class="play-overlay">▶</div>
                </div>
                <div class="card-info">
                    <span class="tag ${side.includes('CT') ? 'tag-ct' : 'tag-t'}">${side}</span>
                    <h3 class="card-title">${item.Name || 'Unnamed'}</h3>
                    <p class="card-site">${item.Site || ''}</p>
                </div>
            `;
            card.addEventListener('click', () => openVideo(item));
            videoGrid.appendChild(card);
        });
    }

    // ── Video player ──────────────────────────────────────
    function openVideo(item) {
        const vId = extractId(item.YouTubeLink || '');
        if (!vId) { alert('Invalid YouTube link.'); return; }

        const isShorts = (item.YouTubeLink || '').includes('/shorts/');

        // Apply sizing classes
        if (isShorts) {
            player.classList.add('is-shorts');
            modalInner.classList.add('is-shorts');
        } else {
            player.classList.remove('is-shorts');
            modalInner.classList.remove('is-shorts');
        }

        player.innerHTML = `<iframe
            src="https://www.youtube.com/embed/${vId}?autoplay=1&rel=0"
            allow="autoplay; fullscreen"
            allowfullscreen></iframe>`;

        videoModal.classList.add('open');
    }

    // ── Helpers ───────────────────────────────────────────
    function extractId(url) {
        if (!url) return '';
        const m = url.match(/(?:youtu\.be\/|v\/|embed\/|shorts\/|watch\?v=|&v=)([^#&?]{11})/);
        return m ? m[1] : '';
    }

    function countLineups(mapNode) {
        let n = 0;
        Object.values(mapNode).forEach(side =>
            Object.values(side).forEach(list => n += list.length)
        );
        return n;
    }

    function showWelcome() {
        document.getElementById('current-path').textContent = 'CS/TACTIC';
        videoGrid.innerHTML = `
            <div style="grid-column:1/-1; text-align:center; padding:80px 24px;">
                <h2 style="font-size:1.5rem; font-weight:800; margin-bottom:12px; text-transform:uppercase; letter-spacing:2px;">Ready for Battle</h2>
                <p style="color:var(--text-muted); max-width:420px; margin:0 auto; font-size:0.875rem; line-height:1.7;">
                    No lineups loaded yet. Ask your admin to configure the API endpoint.
                </p>
            </div>
        `;
    }
});
