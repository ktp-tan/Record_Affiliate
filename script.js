// ============================================
// Record Affiliate - Main Script
// ============================================

(function () {
    'use strict';

    // --- State ---
    const DEFAULT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyGVMrV_s00TIPZP9HflhLv6sxLbZcc-PUkRksYLhgE-ak2d1wPDPBi0Wc-zgKmS9GjvA/exec';

    const state = {
        scriptUrl: localStorage.getItem('appsScriptUrl') || DEFAULT_SCRIPT_URL,
        selectedItemType: '', // Selected type: ไม่สลับฉาก (No Cut), Blur TH, No Re-dub, or empty
        isPremSearch: localStorage.getItem('premSearchMode') === 'true', // Prem Search Mode (PS in Column K of Prem Sheet)
        isThx: localStorage.getItem('thxMode') === 'true', // THX Mode (THX in Column K of Prem Sheet)
        isSubmitting: false,
        history: JSON.parse(localStorage.getItem('submitHistory') || '[]'),
    };

    // --- DOM References ---
    const dom = {
        settingsPanel: document.getElementById('settingsPanel'),
        settingsToggle: document.getElementById('settingsToggle'),
        settingsContent: document.getElementById('settingsContent'),
        scriptUrlInput: document.getElementById('scriptUrl'),
        saveUrlBtn: document.getElementById('saveUrlBtn'),
        connectionStatus: document.getElementById('connectionStatus'),
        clipLink: document.getElementById('clipLink'),
        shopLink: document.getElementById('shopLink'),
        prodName: document.getElementById('prodName'),
        btnTypeNoCut: document.getElementById('btnTypeNoCut'),
        btnTypeHighComs: document.getElementById('btnTypeHighComs'),
        btnTypeNoRedub: document.getElementById('btnTypeNoRedub'),
        submitBtn: document.getElementById('submitBtn'),
        btnPsMode: document.getElementById('btnPsMode'),
        btnThxMode: document.getElementById('btnThxMode'),
        historyList: document.getElementById('historyList'),
        clearHistoryBtn: document.getElementById('clearHistoryBtn'),
        toastContainer: document.getElementById('toastContainer'),
        bgParticles: document.getElementById('bgParticles'),
    };

    // --- Initialize ---
    function init() {
        createParticles();
        setupEventListeners();
        loadSavedUrl();
        renderHistory();
        updateSubmitButton();
    }

    // --- Detect Mobile ---
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth <= 640;

    // --- Haptic Feedback ---
    // Android ใช้ navigator.vibrate ได้ตรงๆ แต่ iPhone (Safari) ไม่รองรับ
    // จึงคลิก <input type="checkbox" switch> ที่ซ่อนไว้แทน ซึ่ง iOS 18+ จะสั่นให้ทุกครั้งที่สวิตช์เปลี่ยน
    const iosHapticLabel = (() => {
        if (navigator.vibrate) return null;
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.setAttribute('switch', '');
        label.appendChild(input);
        label.setAttribute('aria-hidden', 'true');
        label.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';
        document.body.appendChild(label);
        return label;
    })();

    function haptic(pattern) {
        if (navigator.vibrate) {
            navigator.vibrate(pattern);
        } else if (iosHapticLabel) {
            // ต้องเรียกภายใน event ที่ผู้ใช้แตะเท่านั้น iOS ถึงจะสั่น
            iosHapticLabel.click();
        }
    }

    // --- Background Particles ---
    function createParticles() {
        const colors = [
            'rgba(99, 102, 241, 0.3)',
            'rgba(139, 92, 246, 0.25)',
            'rgba(168, 85, 247, 0.2)',
            'rgba(99, 102, 241, 0.15)',
        ];

        // Fewer particles on mobile for better battery life
        const count = isMobile ? 8 : 20;

        for (let i = 0; i < count; i++) {
            const particle = document.createElement('div');
            particle.classList.add('particle');
            const size = Math.random() * 4 + 2;
            particle.style.width = `${size}px`;
            particle.style.height = `${size}px`;
            particle.style.left = `${Math.random() * 100}%`;
            particle.style.background = colors[Math.floor(Math.random() * colors.length)];
            particle.style.animationDuration = `${Math.random() * 15 + 10}s`;
            particle.style.animationDelay = `${Math.random() * 10}s`;
            dom.bgParticles.appendChild(particle);
        }
    }

    // --- Event Listeners ---
    function setupEventListeners() {
        // Settings toggle
        dom.settingsToggle.addEventListener('click', () => {
            dom.settingsPanel.classList.toggle('open');
        });

        // Save URL
        dom.saveUrlBtn.addEventListener('click', saveScriptUrl);
        dom.scriptUrlInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') saveScriptUrl();
        });

        // Paste buttons
        document.querySelectorAll('.btn-paste').forEach((btn) => {
            btn.addEventListener('click', async () => {
                try {
                    const text = await navigator.clipboard.readText();
                    const target = document.getElementById(btn.dataset.target);
                    target.value = text;
                    target.dispatchEvent(new Event('input'));
                    if (btn.dataset.target === 'shopLink' && typeof handleShopLinkAutoExtract === 'function') {
                        handleShopLinkAutoExtract();
                    }

                    // Blur to hide keyboard after paste
                    target.blur();

                    // Haptic feedback on mobile
                    haptic(30);

                    // Quick feedback animation
                    btn.style.color = 'var(--success)';
                    setTimeout(() => {
                        btn.style.color = '';
                    }, 600);
                } catch (err) {
                    // Fallback: focus the input so user can long-press to paste
                    const target = document.getElementById(btn.dataset.target);
                    target.focus();
                    showToast('กดค้างที่ช่องเพื่อวางลิงก์', 'error');
                }
            });
        });

        // Input change -> update submit button
        dom.clipLink.addEventListener('input', updateSubmitButton);
        dom.shopLink.addEventListener('input', updateSubmitButton);
        // พิมพ์แก้ชื่อเอง -> ยกเลิกไฮไลต์คำที่เลือกไว้ (ชื่อในช่องเป็นของผู้ใช้แล้ว)
        dom.prodName.addEventListener('input', clearKeywordSelection);

        // Item Type selection buttons (No Cut, Blur TH, No Re-dub)
        const typeButtons = [dom.btnTypeNoCut, dom.btnTypeHighComs, dom.btnTypeNoRedub];
        typeButtons.forEach(btn => {
            if (btn) {
                btn.addEventListener('click', () => {
                    const value = btn.dataset.value;
                    
                    // If already selected, toggle it off
                    if (state.selectedItemType === value) {
                        state.selectedItemType = '';
                        btn.classList.remove('active');
                    } else {
                        // Select this one, deselect the other
                        state.selectedItemType = value;
                        typeButtons.forEach(b => {
                            if (b) {
                                if (b === btn) {
                                    b.classList.add('active');
                                } else {
                                    b.classList.remove('active');
                                }
                            }
                        });
                    }
                    
                    // Haptic feedback
                    haptic(25);
                });
            }
        });

        // PS / THX Mode Toggle Buttons (write "PS" or "THX" to Column K in Prem Sheet)
        // ใช้คอลัมน์ K ช่องเดียวกัน จึงเปิดได้ทีละปุ่ม: mode คือ 'PS', 'THX' หรือ '' (ปิดทั้งคู่)
        function setColumnKMode(mode) {
            state.isPremSearch = mode === 'PS';
            state.isThx = mode === 'THX';
            localStorage.setItem('premSearchMode', state.isPremSearch ? 'true' : 'false');
            localStorage.setItem('thxMode', state.isThx ? 'true' : 'false');
            dom.btnPsMode.classList.toggle('active', state.isPremSearch);
            dom.btnThxMode.classList.toggle('active', state.isThx);
        }

        // Restore saved state
        setColumnKMode(state.isPremSearch ? 'PS' : (state.isThx ? 'THX' : ''));

        dom.btnPsMode.addEventListener('click', () => {
            setColumnKMode(state.isPremSearch ? '' : 'PS');
            showToast(state.isPremSearch ? 'เปิด PS Mode (บันทึก "PS" ลงคอลัมน์ K ของ Prem Sheet)' : 'ปิด PS Mode', 'info');
            haptic(20);
        });

        dom.btnThxMode.addEventListener('click', () => {
            setColumnKMode(state.isThx ? '' : 'THX');
            showToast(state.isThx ? 'เปิด THX Mode (บันทึก "THX" ลงคอลัมน์ K ของ Prem Sheet)' : 'ปิด THX Mode', 'info');
            haptic(20);
        });

        // Auto-extract name when link is pasted/typed
        function handleShopLinkAutoExtract() {
            const raw = dom.shopLink.value;
            const val = raw ? raw.trim() : '';
            if (!val) return;

            // 1. If it's Shopee/Lazada copy-paste text (containing space/newline/brackets from App copy)
            if (val.includes(' ') || val.includes('[') || val.includes('\n')) {
                const parsed = parsePastedProductInput(val);
                if (parsed && parsed.url) {
                    dom.shopLink.value = parsed.url;
                    updateSubmitButton();

                    if (parsed.name && parsed.name.length >= 2) {
                        dom.prodName.value = parsed.name;
                        renderKeywordSuggestions(parsed.name);
                        showToast('ดึงชื่อสินค้าและลิงก์เรียบร้อย!', 'success');
                        return;
                    } else if (isValidProductUrl(parsed.url)) {
                        fetchNameFromBackend(parsed.url);
                        return;
                    }
                }
            }

            // 2. If it's a clean Shopee/Lazada URL, fetch from Apps Script backend dynamically
            if (isValidProductUrl(val)) {
                fetchNameFromBackend(val);
            }
        }

        dom.shopLink.addEventListener('input', () => {
            handleShopLinkAutoExtract();
            updateSubmitButton();
        });

        dom.shopLink.addEventListener('paste', () => {
            setTimeout(handleShopLinkAutoExtract, 30);
        });

        // Submit
        dom.submitBtn.addEventListener('click', handleSubmit);

        // Clear history
        dom.clearHistoryBtn.addEventListener('click', () => {
            state.history = [];
            localStorage.setItem('submitHistory', '[]');
            localStorage.removeItem('lastSubmittedShopLink');
            localStorage.removeItem('lastSubmittedProdName');
            renderHistory();
            showToast('ล้างประวัติเรียบร้อย', 'success');
        });

        // Keyboard shortcut: Ctrl/Cmd + Enter to submit
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                if (!dom.submitBtn.disabled && !state.isSubmitting) {
                    handleSubmit();
                }
            }
        });
    }

    // --- Save Script URL ---
    function saveScriptUrl() {
        const url = dom.scriptUrlInput.value.trim();
        if (!url) {
            showToast('กรุณาใส่ URL ของ Apps Script', 'error');
            return;
        }

        if (!url.startsWith('https://script.google.com/')) {
            showToast('URL ไม่ถูกต้อง ต้องเป็น Google Apps Script URL', 'error');
            return;
        }

        state.scriptUrl = url;
        localStorage.setItem('appsScriptUrl', url);
        updateConnectionStatus(true);
        showToast('บันทึก URL สำเร็จ!', 'success');
        updateSubmitButton();

        // Close settings after save
        setTimeout(() => {
            dom.settingsPanel.classList.remove('open');
        }, 500);
    }

    // --- Load Saved URL ---
    function loadSavedUrl() {
        if (state.scriptUrl) {
            dom.scriptUrlInput.value = state.scriptUrl;
            updateConnectionStatus(true);
        } else {
            // Auto-open settings if no URL saved
            dom.settingsPanel.classList.add('open');
        }
    }

    // --- Update Connection Status ---
    function updateConnectionStatus(connected) {
        const statusEl = dom.connectionStatus;
        if (connected) {
            statusEl.classList.add('connected');
            statusEl.querySelector('.status-text').textContent = 'เชื่อมต่อแล้ว';
        } else {
            statusEl.classList.remove('connected');
            statusEl.querySelector('.status-text').textContent = 'ยังไม่ได้ตั้งค่า';
        }
    }

    // --- Helpers for Last Submitted Link (Auto-Copy Feature) ---
    function getLastShopeeLink() {
        const saved = localStorage.getItem('lastSubmittedShopLink');
        if (saved) return saved;
        if (state.history && state.history.length > 0) {
            for (const item of state.history) {
                if (item.shopLink) return item.shopLink;
            }
        }
        return '';
    }

    function getLastProdName() {
        const saved = localStorage.getItem('lastSubmittedProdName');
        if (saved) return saved;
        if (state.history && state.history.length > 0) {
            for (const item of state.history) {
                if (item.prodName) return item.prodName;
            }
        }
        return '';
    }

    // --- Update Submit Button ---
    function updateSubmitButton() {
        const hasClipLink = dom.clipLink.value.trim() !== '';
        const hasUrl = state.scriptUrl !== '';

        dom.submitBtn.disabled = !(hasClipLink && hasUrl);
    }

    // --- Handle Submit ---
    function handleSubmit() {
        if (state.isSubmitting) return;

        const clipLink = dom.clipLink.value.trim();
        const shopLink = dom.shopLink.value.trim();
        const prodName = dom.prodName.value.trim();

        if (!clipLink) {
            showToast('กรุณากรอกลิงก์คลิป', 'error');
            return;
        }

        if (!state.scriptUrl) {
            showToast('กรุณาตั้งค่า Apps Script URL ก่อน', 'error');
            dom.settingsPanel.classList.add('open');
            return;
        }

        // ถ้ามีการระบุ shopLink ให้จำไว้ใน localStorage
        if (shopLink) {
            localStorage.setItem('lastSubmittedShopLink', shopLink);
            if (prodName) {
                localStorage.setItem('lastSubmittedProdName', prodName);
            }
        }

        // Lock submit to prevent double click
        state.isSubmitting = true;

        // แนบ itemType และ PS/THX Mode เข้าไปใน prodName ด้วยตัวคั่น ||| (เพื่อความชัวร์แบบ 100%)
        let finalProdName = prodName;
        const extraFlags = [];
        extraFlags.push(state.selectedItemType || '');
        if (state.isPremSearch) {
            extraFlags.push('PS');
        } else if (state.isThx) {
            extraFlags.push('THX');
        }
        if (extraFlags.length > 0) {
            finalProdName = prodName + '|||' + extraFlags.join('|||');
        }

        // 1. Send data to Google Sheets in the background with auto-retry
        // ถ้า shopLink เป็นค่าว่าง หลังบ้าน (Apps Script) จะดึงลิงก์และชื่อสินค้าจากแถวล่าสุดของ Main Sheet ให้อัตโนมัติ
        const postBody = JSON.stringify({
            clipLink: clipLink,
            shopLink: shopLink,
            prodName: finalProdName,
            premSearch: state.isPremSearch,
            thxMode: state.isThx,
        });
        // แปลงอักขระ non-ASCII (ภาษาไทย) เป็น Unicode escape เพื่อป้องกันปัญหา encoding ตอนส่งข้อมูล
        const safeBody = postBody.replace(/[\u007F-\uFFFF]/g, (c) => {
            return String.fromCharCode(92) + 'u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4);
        });

        function sendWithRetry(payload, retriesLeft = 2) {
            return fetch(state.scriptUrl, {
                method: 'POST',
                mode: 'no-cors',
                keepalive: true,
                headers: {
                    'Content-Type': 'text/plain;charset=UTF-8',
                },
                body: payload,
            }).catch(error => {
                if (retriesLeft > 0) {
                    console.warn(`Send failed, retrying in 1.5s... (${retriesLeft} retries left)`);
                    setTimeout(() => sendWithRetry(payload, retriesLeft - 1), 1500);
                } else {
                    console.error('All send retries failed:', error);
                    showToast('ส่งข้อมูลไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต', 'error');
                }
            });
        }

        sendWithRetry(safeBody);

        // 2. Immediate UI response (No waiting!)
        dom.submitBtn.classList.add('success');

        // Haptic feedback on mobile
        haptic([80, 40, 80]);

        // Add to history instantly
        const sheetLabel = 'Main Sheet';
        const displayShopLink = shopLink || (getLastShopeeLink() || '(ใช้ลิงก์ล่าสุดจากชีต)');
        const displayProdName = prodName || (shopLink ? '' : (getLastProdName() || ''));
        addToHistory(clipLink, displayShopLink, sheetLabel, displayProdName);

        if (shopLink) {
            showToast('บันทึกประวัติแล้ว กำลังส่งไป Google Sheets...', 'success');
        } else {
            showToast('บันทึกแล้ว! (หลังบ้านดึงลิงก์ Shopee ล่าสุดให้)', 'success');
        }

        // Clear inputs instantly (ยกเลิกการดึงชื่อที่ค้างอยู่ ไม่ให้ชื่อเก่าเด้งกลับมาในฟอร์มใหม่)
        cancelNameFetch();
        dom.clipLink.value = '';
        dom.shopLink.value = '';
        dom.prodName.value = '';
        
        // Reset item type selection
        state.selectedItemType = '';
        if (dom.btnTypeNoCut) dom.btnTypeNoCut.classList.remove('active');
        if (dom.btnTypeHighComs) dom.btnTypeHighComs.classList.remove('active');
        if (dom.btnTypeNoRedub) dom.btnTypeNoRedub.classList.remove('active');
        
        const suggestionsContainer = document.getElementById('keywordSuggestions');
        if (suggestionsContainer) suggestionsContainer.innerHTML = '';

        // Blur active input to hide keyboard on mobile
        if (document.activeElement) document.activeElement.blur();

        // Reset button state after 1 second so they can quickly submit the next one
        setTimeout(() => {
            dom.submitBtn.classList.remove('success');
            state.isSubmitting = false;
            updateSubmitButton();
        }, 1000);
    }

    // --- History Management ---
    function addToHistory(clipLink, shopLink, sheet, prodName) {
        const item = {
            clipLink,
            shopLink,
            sheet,
            prodName: prodName || '',
            timestamp: new Date().toISOString(),
        };

        state.history.unshift(item);

        // Keep only last 20 entries
        if (state.history.length > 20) {
            state.history = state.history.slice(0, 20);
        }

        localStorage.setItem('submitHistory', JSON.stringify(state.history));
        renderHistory();
    }

    function renderHistory() {
        if (state.history.length === 0) {
            dom.historyList.innerHTML = `
                <div class="history-empty">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <polyline points="14 2 14 8 20 8"/>
                        <line x1="16" y1="13" x2="8" y2="13"/>
                        <line x1="16" y1="17" x2="8" y2="17"/>
                    </svg>
                    <p>ยังไม่มีประวัติการบันทึก</p>
                </div>
            `;
            return;
        }

        dom.historyList.innerHTML = state.history
            .map((item) => {
                const time = formatTime(item.timestamp);
                const displayTitle = item.prodName ? `🏷️ ${escapeHtml(item.prodName)}` : item.sheet;
                return `
                    <div class="history-item">
                        <div class="history-item-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="20 6 9 17 4 12"/>
                            </svg>
                        </div>
                        <div class="history-item-content">
                            <div class="history-item-sheet">${displayTitle}</div>
                            <div class="history-item-links">
                                <div class="history-item-link"><span>🎬</span> ${escapeHtml(truncateUrl(item.clipLink))}</div>
                                <div class="history-item-link"><span>🛒</span> ${escapeHtml(truncateUrl(item.shopLink))}</div>
                            </div>
                        </div>
                        <div class="history-item-time">${time}</div>
                    </div>
                `;
            })
            .join('');
    }

    // --- Toast Notifications ---
    function showToast(message, type = 'success') {
        const icon =
            type === 'success'
                ? `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`
                : `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `${icon}<span>${message}</span>`;

        dom.toastContainer.appendChild(toast);

        // Auto remove after 3.5 seconds
        setTimeout(() => {
            toast.classList.add('toast-out');
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }

    // --- Utilities ---
    function parsePastedProductInput(text) {
        const urlRegex = /(https?:\/\/[^\s]+)/;
        const urlMatch = text.match(urlRegex);
        
        if (urlMatch) {
            const url = urlMatch[0];
            let name = "";
            
            // Try to find name in brackets [Product Name]
            const bracketMatch = text.match(/\[(.*?)\]/);
            if (bracketMatch) {
                name = bracketMatch[1];
            } else {
                // Otherwise take text before the URL, or after the URL if before is empty
                let rawCandidate = text.split(url)[0].trim();
                if (!rawCandidate) {
                    rawCandidate = text.split(url)[1] ? text.split(url)[1].trim() : "";
                }

                if (rawCandidate) {
                    // 1. Remove prefixes
                    const prefixes = [
                        /^ลองดู\s*/i,
                        /^ลองเข้ามาดูสินค้า\s*/i,
                        /^ช้อปเลย!\s*/i,
                        /^แนะนำ\s*/i,
                        /^รีวิว\s*/i,
                        /^พิกัด\s*/i
                    ];
                    for (const pref of prefixes) {
                        rawCandidate = rawCandidate.replace(pref, "");
                    }

                    // 2. Cut off at suffixes
                    const suffixes = [
                        ' ในราคา',
                        ' ลดราคา',
                        ' เหลือ ',
                        ' ซื้อได้ในแอป',
                        ' ที่ Shopee',
                        ' ที่ Lazada',
                        ' ช้อปเลย',
                        ' สนใจสั่งซื้อ',
                        ' พิกัด'
                    ];
                    
                    let cleanName = rawCandidate;
                    for (const suff of suffixes) {
                        if (cleanName.includes(suff)) {
                            cleanName = cleanName.split(suff)[0];
                        }
                    }
                    
                    name = cleanName.trim();
                }
            }
            
            return { url, name: name.substring(0, 100) }; // limit length
        }
        return null;
    }

    function escapeHtml(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function truncateUrl(url) {
        if (url.length > 50) {
            return url.substring(0, 47) + '...';
        }
        return url;
    }

    function formatTime(isoString) {
        const date = new Date(isoString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);

        if (diffMins < 1) return 'เมื่อกี้';
        if (diffMins < 60) return `${diffMins} นาที`;
        if (diffHours < 24) return `${diffHours} ชม.`;

        return date.toLocaleDateString('th-TH', {
            day: 'numeric',
            month: 'short',
        });
    }

    // --- Keyword Suggestions ---
    function generateKeywordSuggestions(title) {
        if (!title) return [];
        
        // Remove English, numbers, and special characters
        const cleanTitle = title
            .replace(/[A-Za-z0-9]/g, ' ')
            .replace(/[^\u0e00-\u0e7f\s]/g, ' ');
            
        const segments = cleanTitle.split(/\s+/).filter(s => s.length >= 2);
        const junkWords = ['ลองดู', 'ของแท้', 'พร้อมส่ง', 'ลดราคา', 'ราคา', 'ที่', 'ใน', 'แบบ', 'ของ', 'และ', 'หรือ', 'ที่นี่', 'เลย'];
        const keywords = [];
        const seen = new Set();
        
        for (const seg of segments) {
            if (seg.length >= 3 && !junkWords.includes(seg) && !seen.has(seg)) {
                keywords.push(seg);
                seen.add(seg);
            }
        }
        
        return keywords.slice(0, 5); // Return up to 5 suggested keywords
    }

    // เลือกได้หลายคำ: แตะเพื่อเลือก/ยกเลิก ชื่อสินค้าจะเรียงตามลำดับที่แตะ ถ้ายกเลิกหมดจะกลับเป็นชื่อเต็ม
    let keywordFullTitle = '';
    let selectedKeywords = [];

    function syncKeywordBadges() {
        const container = document.getElementById('keywordSuggestions');
        if (!container) return;
        container.querySelectorAll('.keyword-badge').forEach(badge => {
            const order = selectedKeywords.indexOf(badge.dataset.keyword);
            badge.classList.toggle('selected', order !== -1);
            badge.dataset.order = order !== -1 ? String(order + 1) : '';
        });
    }

    function clearKeywordSelection() {
        if (selectedKeywords.length === 0) return;
        selectedKeywords = [];
        syncKeywordBadges();
    }

    function renderKeywordSuggestions(title) {
        const container = document.getElementById('keywordSuggestions');
        if (!container) return;

        container.innerHTML = '';
        keywordFullTitle = title || '';
        selectedKeywords = [];
        const keywords = generateKeywordSuggestions(title);

        if (keywords.length === 0) return;

        keywords.forEach(kw => {
            const badge = document.createElement('div');
            badge.className = 'keyword-badge';
            badge.textContent = kw;
            badge.dataset.keyword = kw;
            badge.addEventListener('click', () => {
                const idx = selectedKeywords.indexOf(kw);
                if (idx === -1) {
                    selectedKeywords.push(kw);
                } else {
                    selectedKeywords.splice(idx, 1);
                }
                dom.prodName.value = selectedKeywords.length > 0 ? selectedKeywords.join(' ') : keywordFullTitle;
                syncKeywordBadges();
                updateSubmitButton();
                haptic(20); // Small haptic tap
            });
            container.appendChild(badge);
        });
    }

    // --- Dynamic Name Fetching Helpers ---
    // Shopee บล็อก IP ของเซิร์ฟเวอร์ (Google/Cloudflare) จึงให้ Jina Reader เปิดหน้าแทนด้วย WhatsApp User-Agent
    const JINA_READER_URL = 'https://r.jina.ai/';
    let fetchTimeout = null;
    let fetchAbortController = null;

    function sanitizeProductTitle(raw) {
        if (!raw) return '';
        return raw
            .replace(/\s*\|\s*(Shopee|Lazada).*$/i, '')
            .replace(/\s*(\.\.\.|…)\s*$/, '')
            .trim();
    }

    function applyFetchedProductName(title) {
        dom.prodName.value = title;
        dom.prodName.placeholder = 'ชื่อสินค้า (ดึงให้อัตโนมัติจากลิงก์ที่วาง)';
        renderKeywordSuggestions(title);
        showToast('ดึงชื่อสินค้าสำเร็จ!', 'success');
        dom.prodName.disabled = false;
        updateSubmitButton();
    }

    function cancelNameFetch() {
        if (fetchTimeout) clearTimeout(fetchTimeout);
        if (fetchAbortController) fetchAbortController.abort();
        dom.prodName.disabled = false;
        dom.prodName.placeholder = 'ชื่อสินค้า เช่น ค้อน, ที่แงะหิน...';
    }

    // คืนค่า { title, truncated } — ลิงก์สั้นจะได้ชื่อที่ Shopee ตัดท้ายด้วย "..."
    // ใช้ X-Engine: direct (ไม่เปิดเบราว์เซอร์) เร็ว ~1-2 วิ แทน ~16 วิ เมื่อ Jina ยังไม่มี cache
    async function fetchTitleViaJina(url, signal) {
        const res = await fetch(JINA_READER_URL + url, {
            headers: {
                'Accept': 'application/json',
                'X-User-Agent': 'WhatsApp/2.23.20.0',
                'X-Return-Format': 'text',
                'X-Engine': 'direct',
            },
            signal: signal,
        });
        if (!res.ok) return null;
        const json = await res.json();
        const raw = (json && json.data && json.data.title) || '';
        const title = sanitizeProductTitle(raw);
        if (!title || /^Shopee/i.test(title) || title.length <= 2) return null;
        return { title, truncated: /(\.\.\.|…)\s*$/.test(raw) };
    }

    function fetchNameFromBackend(url) {
        let cleanUrl = url.trim();
        if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
            cleanUrl = 'https://' + cleanUrl;
        }

        // Show loading state
        dom.prodName.value = '';
        dom.prodName.placeholder = '⏳ กำลังดึงชื่อสินค้าอัตโนมัติ...';
        dom.prodName.disabled = true;

        // Debounce to prevent multiple API requests
        if (fetchTimeout) clearTimeout(fetchTimeout);

        fetchTimeout = setTimeout(async () => {
            if (fetchAbortController) fetchAbortController.abort();
            fetchAbortController = new AbortController();
            const signal = fetchAbortController.signal;

            // ตรวจหา shopId และ itemId โดยตรงจากลิงก์ (เช่น shopee.co.th/product/123/456 หรือ opaanlp/123/456 หรือ -i.123.456)
            const idMatch = cleanUrl.match(/opaanlp\/(\d+)\/(\d+)/i) ||
                            cleanUrl.match(/product\/(\d+)\/(\d+)/i) ||
                            cleanUrl.match(/-i\.(\d+)\.(\d+)/i);
            const isShopee = /shopee|shp\.ee|shope\.ee/i.test(cleanUrl);
            const jinaTarget = idMatch && isShopee
                ? `https://shopee.co.th/product/${idMatch[1]}/${idMatch[2]}`
                : cleanUrl;

            // วิธีที่ 1: Jina Reader (เร็ว ~1-2 วินาที) — หน้า Product โหมด direct สำเร็จประมาณครึ่งหนึ่ง จึงลอง 2 ครั้ง
            const attempts = idMatch && isShopee ? 2 : 1;
            for (let i = 0; i < attempts; i++) {
                try {
                    const result = await fetchTitleViaJina(jinaTarget, signal);
                    if (result) {
                        applyFetchedProductName(result.title);
                        // ลิงก์สั้นได้ชื่อถูกตัดท้าย → ให้ Apps Script แกะ ID จาก redirect แล้วขอชื่อเต็มมาแทนแบบเงียบๆ
                        if (result.truncated && isShopee) upgradeToFullName(cleanUrl, result.title, signal);
                        return;
                    }
                } catch (err) {
                    if (err.name === 'AbortError') return;
                    console.warn('Jina reader failed:', err);
                }
            }

            // วิธีที่ 2: Fallback เรียก Google Apps Script backend
            callBackendExtract(cleanUrl);
        }, 150);
    }

    function upgradeToFullName(cleanUrl, shortTitle, signal) {
        if (!state.scriptUrl) return;
        const fetchUrl = `${state.scriptUrl}?action=extractName&url=${encodeURIComponent(cleanUrl)}`;
        fetch(fetchUrl, { signal: signal })
            .then(res => res.json())
            .then(data => {
                const full = data && data.status === 'success' ? data.productName : '';
                // แทนที่เฉพาะเมื่อผู้ใช้ยังไม่ได้แก้ชื่อเอง และได้ชื่อที่ยาวกว่าจริง
                if (full && full.length > shortTitle.length && dom.prodName.value === shortTitle) {
                    dom.prodName.value = full;
                    renderKeywordSuggestions(full);
                }
            })
            .catch(err => {
                if (err.name !== 'AbortError') console.warn('Full name upgrade failed:', err);
            });
    }

    function callBackendExtract(cleanUrl) {
        if (!state.scriptUrl) {
            dom.prodName.placeholder = 'ไม่สามารถดึงชื่อสินค้าได้ กรุณาพิมพ์เอง';
            dom.prodName.disabled = false;
            return;
        }

        const fetchUrl = `${state.scriptUrl}?action=extractName&url=${encodeURIComponent(cleanUrl)}`;
        fetch(fetchUrl, { signal: fetchAbortController.signal })
            .then(res => res.json())
            .then(data => {
                if (data && data.status === 'success' && data.productName) {
                    applyFetchedProductName(data.productName);
                } else {
                    dom.prodName.placeholder = 'ไม่สามารถดึงชื่อสินค้าได้ กรุณาพิมพ์เอง';
                    dom.prodName.disabled = false;
                    updateSubmitButton();
                }
            })
            .catch(err => {
                if (err.name === 'AbortError') return;
                console.error('Fetch name error:', err);
                dom.prodName.placeholder = 'ไม่สามารถดึงชื่อสินค้าได้ กรุณาพิมพ์เอง';
                dom.prodName.disabled = false;
                updateSubmitButton();
            });
    }

    function isValidProductUrl(str) {
        if (!str) return false;
        const s = str.trim().toLowerCase();
        const hasDomain = s.includes('shopee.co.th') || s.includes('shope.ee') || s.includes('shp.ee') || s.includes('lazada.co.th') || s.includes('s.lazada.co.th');
        return hasDomain && (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('www.') || s.indexOf('/') !== -1);
    }

    // --- Start ---
    init();
})();
