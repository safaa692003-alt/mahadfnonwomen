/**
 * Appwrite Cloud Databases & Realtime Sync Layer - Girls Institute
 * مزامنة سحابية سريعة في الخلفية عبر Appwrite لمعهد الفنون الجميلة للبنات
 * مع عزل كامل للذاكرة المحلية (localStorage / sessionStorage / Cookie) عن معهد البنين
 */
(function () {
    'use strict';

    // إعدادات مشروع Appwrite (نفس قاعدة البيانات مع جداول مستقلة للبنات)
    const appwriteConfig = {
        endpoint: "https://fra.cloud.appwrite.io/v1",
        projectId: "6b1b0c6a00354d97d2ed",
        databaseId: "boys_db",
        collectionId: "6b1d7b6f0021a0c7b1f4",
        chunksCollectionId: "6b1d84bf0026a47be7fd"
    };

    const LOCAL_PREFIX = 'girls_app__';
    const META_TS_KEY = '__aw_girls_meta_ts__';
    const BOYS_LEAK_CLEANUP_FLAG = 'girls_boys_leak_cleanup_2026_12_12_v1';
    const CHUNK_CHAR_LIMIT = 55000;
    const CLIENT_ID = 'cg_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();

    const LOCAL_ONLY_KEYS = new Set([
        'current_user',
        META_TS_KEY
    ]);

    function isOtherInstituteKey(key) {
        if (!key) return false;
        const k = String(key);
        return (
            k.startsWith('boys_') ||
            k.startsWith('marks_boys_') ||
            k.startsWith('master_sheet_boys_') ||
            k.startsWith('student_results_boys_') ||
            k.startsWith('teacher_boys_') ||
            k === 'teachers_boys'
        );
    }

    function isBoysRecordDoc(key, valueStr) {
        if (!key || !String(key).startsWith('record_')) return false;
        const k = String(key);
        if (k.endsWith('/ب') || k.includes('_boys_')) return true;
        if (!valueStr) return false;
        try {
            const rec = JSON.parse(valueStr);
            if (!rec || typeof rec !== 'object') return false;
            const meta = (rec.meta && typeof rec.meta === 'object') ? rec.meta : {};
            const inst = String(rec.institute || meta['inp-institute-name'] || '').toLowerCase();
            const gender = String(rec.gender || '').toLowerCase();
            const regNum = String(rec.regNum || meta['inp-student-reg-num'] || '');
            if (inst.includes('بنين') || inst.includes('boys')) return true;
            if (gender === 'male' || gender === 'ذكر' || gender === 'بنين') return true;
            if (regNum.endsWith('/ب')) return true;
        } catch (e) {}
        return false;
    }

    function isLocalOnlyKey(key) {
        if (!key) return true;
        if (LOCAL_ONLY_KEYS.has(key)) return true;
        if (isOtherInstituteKey(key)) return true;
        if (key.startsWith('__fb_')) return true;
        if (key.startsWith('__aw_')) return true;
        if (key.startsWith('firestore_')) return true;
        if (key.startsWith('firebase')) return true;
        if (key.endsWith('_roster_v2026_1')) return true;
        return false;
    }

    // توليد معرف مستند صالح لـ Appwrite (بحد أقصى 36 حرفاً: أحرف وأرقام و _ فقط ولا يبدأ بـ _)
    function toDocId(key) {
        const str = String(key || '');
        let h1 = 0x811c9dc5;
        let h2 = 0x9e3779b9;
        for (let i = 0; i < str.length; i++) {
            const c = str.charCodeAt(i);
            h1 ^= c;
            h1 = Math.imul(h1, 0x01000193) >>> 0;
            h2 ^= c + i;
            h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
        }
        return `g_${h1.toString(36)}_${h2.toString(36)}_${str.length.toString(36)}`;
    }

    const nativeSetItem = Storage.prototype.setItem;
    const nativeRemoveItem = Storage.prototype.removeItem;
    const nativeGetItem = Storage.prototype.getItem;
    const nativeKey = Storage.prototype.key;
    const nativeClear = Storage.prototype.clear;
    const nativeLengthDesc = Object.getOwnPropertyDescriptor(Storage.prototype, 'length');
    const nativeLengthGetter = nativeLengthDesc && nativeLengthDesc.get;

    function toRawKey(key) {
        return LOCAL_PREFIX + String(key);
    }

    function rawGetLocal(key) {
        return nativeGetItem.call(window.localStorage, toRawKey(key));
    }

    function rawSetLocal(key, val) {
        return nativeSetItem.call(window.localStorage, toRawKey(key), String(val));
    }

    function rawRemoveLocal(key) {
        return nativeRemoveItem.call(window.localStorage, toRawKey(key));
    }

    function getGirlsLocalKeys() {
        const keys = [];
        try {
            const len = nativeLengthGetter ? nativeLengthGetter.call(window.localStorage) : 0;
            for (let i = 0; i < len; i++) {
                const rk = nativeKey.call(window.localStorage, i);
                if (rk && rk.startsWith(LOCAL_PREFIX)) {
                    keys.push(rk.slice(LOCAL_PREFIX.length));
                }
            }
        } catch (e) {}
        return keys;
    }

    // عزل localStorage.length و localStorage.key و localStorage.clear خاص بتطبيق البنات فقط
    try {
        if (nativeLengthDesc && nativeLengthDesc.configurable) {
            Object.defineProperty(Storage.prototype, 'length', {
                configurable: true,
                enumerable: true,
                get: function () {
                    if (this === window.localStorage) {
                        return getGirlsLocalKeys().length;
                    }
                    return nativeLengthGetter ? nativeLengthGetter.call(this) : 0;
                }
            });
        }
    } catch (e) {}

    Storage.prototype.key = function (index) {
        if (this === window.localStorage) {
            const keys = getGirlsLocalKeys();
            return index >= 0 && index < keys.length ? keys[index] : null;
        }
        return nativeKey.call(this, index);
    };

    Storage.prototype.clear = function () {
        if (this === window.localStorage) {
            const keys = getGirlsLocalKeys();
            keys.forEach(k => rawRemoveLocal(k));
            memoryFallback.clear();
            return;
        }
        return nativeClear.call(this);
    };

    const memoryFallback = new Map();
    const AUTH_COOKIE_NAME = 'mahad_girls_current_user';
    const PROTECTED_KEYS = new Set([
        'current_user',
        'users_db',
        'teachers_girls',
        'subject_codes_registry',
        BOYS_LEAK_CLEANUP_FLAG
    ]);

    function setCookieUser(strVal) {
        try {
            document.cookie = `${AUTH_COOKIE_NAME}=${encodeURIComponent(strVal)}; path=/; max-age=86400; SameSite=Lax`;
        } catch (e) {}
    }

    function getCookieUser() {
        try {
            const match = document.cookie.match(/(?:^|;\s*)mahad_girls_current_user=([^;]*)/);
            if (match && match[1]) {
                return decodeURIComponent(match[1]);
            }
        } catch (e) {}
        return null;
    }

    function clearCookieUser() {
        try {
            document.cookie = `${AUTH_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
            document.cookie = `${AUTH_COOKIE_NAME}=; max-age=0; SameSite=Lax`;
        } catch (e) {}
    }

    function freeLocalStorageSpaceFor(targetKey, neededChars) {
        try {
            const candidates = [];
            const keys = getGirlsLocalKeys();
            for (const k of keys) {
                if (!k || k === targetKey || PROTECTED_KEYS.has(k)) continue;
                const val = rawGetLocal(k) || '';
                let priority = 1;
                if (k === 'institute_activity_logs' || k === META_TS_KEY) priority = 3;
                candidates.push({ key: k, len: val.length, priority, val });
            }

            candidates.sort((a, b) => (b.priority - a.priority) || (b.len - a.len));

            let freed = 0;
            const targetFree = Math.max(neededChars * 2, 120000);
            for (const item of candidates) {
                if (item.key !== 'institute_activity_logs' && item.key !== META_TS_KEY) {
                    memoryFallback.set(item.key, item.val);
                }
                rawRemoveLocal(item.key);
                freed += item.len + item.key.length;
                if (freed >= targetFree) break;
            }
        } catch (e) {}
    }

    function safeLocalSetItem(key, value) {
        const strVal = String(value);
        memoryFallback.set(key, strVal);

        if (key === 'current_user') {
            try {
                nativeSetItem.call(sessionStorage, toRawKey('current_user'), strVal);
            } catch (e) {}
            setCookieUser(strVal);
        }

        try {
            rawSetLocal(key, strVal);
            return true;
        } catch (err) {
            if (PROTECTED_KEYS.has(key) || strVal.length < 1500000) {
                freeLocalStorageSpaceFor(key, strVal.length);
                try {
                    rawSetLocal(key, strVal);
                    return true;
                } catch (retryErr) {
                    console.warn('LocalStorage quota still full for key:', key);
                }
            }
            return false;
        }
    }

    (function restoreSessionIfNeeded() {
        try {
            const existingLocal = rawGetLocal('current_user');
            if (!existingLocal) {
                let fallbackUser = null;
                try {
                    fallbackUser = nativeGetItem.call(sessionStorage, toRawKey('current_user'));
                } catch (e) {}
                if (!fallbackUser) {
                    fallbackUser = getCookieUser();
                }
                if (fallbackUser) {
                    safeLocalSetItem('current_user', fallbackUser);
                }
            } else {
                try {
                    nativeSetItem.call(sessionStorage, toRawKey('current_user'), existingLocal);
                } catch (e) {}
                setCookieUser(existingLocal);
            }
        } catch (e) {}
    })();

    let localTsCache = null;
    let metaSaveTimer = null;

    function getLocalTimestamps() {
        if (localTsCache) return localTsCache;
        try {
            localTsCache = JSON.parse(rawGetLocal(META_TS_KEY) || '{}');
        } catch (e) {
            localTsCache = {};
        }
        return localTsCache;
    }

    function persistLocalTimestamps() {
        if (!localTsCache) return;
        try {
            rawSetLocal(META_TS_KEY, JSON.stringify(localTsCache));
        } catch (e) {}
    }

    function schedulePersistLocalTimestamps() {
        clearTimeout(metaSaveTimer);
        metaSaveTimer = setTimeout(persistLocalTimestamps, 500);
    }

    function setLocalTimestamp(key, ts) {
        const map = getLocalTimestamps();
        map[key] = ts;
        schedulePersistLocalTimestamps();
    }

    function removeLocalTimestamp(key) {
        const map = getLocalTimestamps();
        delete map[key];
        schedulePersistLocalTimestamps();
    }

    let statusPillEl = null;

    function ensureStatusPill() {
        if (statusPillEl || !document.body) return statusPillEl;
        const style = document.createElement('style');
        style.textContent = `
            #fb-sync-status-pill {
                position: fixed;
                bottom: calc(12px + env(safe-area-inset-bottom, 0px));
                left: 12px;
                z-index: 99999;
                display: inline-flex;
                align-items: center;
                gap: 7px;
                padding: 7px 13px;
                border-radius: 999px;
                font-family: 'ALAWI-3-8', Arial, sans-serif;
                font-size: 12px;
                font-weight: 700;
                color: #ffffff;
                background: #0f172a;
                box-shadow: 0 4px 14px rgba(0, 0, 0, 0.22);
                opacity: 0.92;
                transition: all 0.25s ease;
                pointer-events: auto;
                cursor: default;
                user-select: none;
            }
            #fb-sync-status-pill .fb-dot {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: #22c55e;
                flex-shrink: 0;
            }
            #fb-sync-status-pill.syncing .fb-dot { background: #f59e0b; }
            #fb-sync-status-pill.offline .fb-dot { background: #94a3b8; }
            #fb-sync-status-pill.error .fb-dot { background: #ef4444; }
            #fb-sync-status-pill.has-update {
                background: #0284c7;
                cursor: pointer;
            }
            @media print {
                #fb-sync-status-pill { display: none !important; }
            }
        `;
        document.head.appendChild(style);

        statusPillEl = document.createElement('div');
        statusPillEl.id = 'fb-sync-status-pill';
        statusPillEl.className = 'syncing';
        statusPillEl.innerHTML = '<span class="fb-dot"></span><span class="fb-text">جاري الاتصال بـ Appwrite...</span>';
        document.body.appendChild(statusPillEl);
        return statusPillEl;
    }

    function setSyncStatus(state, text, onClick) {
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', () => setSyncStatus(state, text, onClick), { once: true });
            return;
        }
        const el = ensureStatusPill();
        if (!el) return;
        el.className = state;
        const textEl = el.querySelector('.fb-text');
        if (textEl) textEl.textContent = text;
        el.onclick = onClick || null;
        el.style.cursor = onClick ? 'pointer' : 'default';
    }

    const pendingUpserts = new Map();
    const pendingDeletes = new Set();
    let flushTimer = null;
    let isFlushing = false;
    let isFirstSync = true;
    let client = null;
    let databases = null;

    Storage.prototype.getItem = function (key) {
        if (this === window.localStorage) {
            const val = rawGetLocal(key);
            if (val !== null) return val;
            if (memoryFallback.has(key)) {
                return memoryFallback.get(key);
            }
            if (key === 'current_user') {
                try {
                    const sVal = nativeGetItem.call(sessionStorage, toRawKey('current_user'));
                    if (sVal) return sVal;
                } catch (e) {}
                const cVal = getCookieUser();
                if (cVal) return cVal;
            }
            return null;
        }
        if (this === window.sessionStorage && key === 'current_user') {
            return nativeGetItem.call(this, toRawKey('current_user'));
        }
        return nativeGetItem.call(this, key);
    };

    Storage.prototype.setItem = function (key, value) {
        const strVal = String(value);
        if (this === window.localStorage) {
            const prevVal = rawGetLocal(key);
            safeLocalSetItem(key, strVal);

            if (!isLocalOnlyKey(key) && !isBoysRecordDoc(key, strVal) && databases) {
                if (prevVal === strVal) return;
                if (!isFirstSync) {
                    setLocalTimestamp(key, Date.now());
                }
                pendingDeletes.delete(key);
                pendingUpserts.set(key, strVal);
                scheduleFlush(1500);
            }
        } else if (this === window.sessionStorage && key === 'current_user') {
            try {
                nativeSetItem.call(this, toRawKey('current_user'), strVal);
            } catch (e) {}
        } else {
            try {
                nativeSetItem.call(this, key, strVal);
            } catch (e) {}
        }
    };

    Storage.prototype.removeItem = function (key) {
        if (this === window.localStorage) {
            rawRemoveLocal(key);
            memoryFallback.delete(key);
            if (key === 'current_user') {
                try {
                    nativeRemoveItem.call(sessionStorage, toRawKey('current_user'));
                } catch (e) {}
                clearCookieUser();
            }
            if (!isLocalOnlyKey(key) && databases) {
                pendingUpserts.delete(key);
                pendingDeletes.add(key);
                scheduleFlush(350);
            }
        } else if (this === window.sessionStorage && key === 'current_user') {
            try {
                nativeRemoveItem.call(this, toRawKey('current_user'));
            } catch (e) {}
        } else {
            nativeRemoveItem.call(this, key);
        }
    };

    // التحقق من توفر مكتبة Appwrite وإعدادات المشروع
    if (typeof Appwrite === 'undefined') {
        document.addEventListener('DOMContentLoaded', () => {
            setSyncStatus('offline', 'الوضع المحلي (تعذر تحميل مكتبة Appwrite)', () => location.reload());
        });
        return;
    }

    const isConfigured =
        appwriteConfig.projectId &&
        !appwriteConfig.projectId.startsWith('YOUR_') &&
        appwriteConfig.databaseId &&
        !appwriteConfig.databaseId.startsWith('YOUR_');

    if (!isConfigured) {
        document.addEventListener('DOMContentLoaded', () => {
            setSyncStatus('offline', 'الوضع المحلي (يرجى إضافة معرف مشروع Appwrite)');
        });
        return;
    }

    try {
        client = new Appwrite.Client()
            .setEndpoint(appwriteConfig.endpoint)
            .setProject(appwriteConfig.projectId);
        databases = new Appwrite.Databases(client);
    } catch (err) {
        console.warn('Appwrite init error:', err);
        document.addEventListener('DOMContentLoaded', () => {
            setSyncStatus('error', 'خطأ في تهيئة الاتصال بـ Appwrite');
        });
        return;
    }

    function scheduleFlush(delayMs = 2500) {
        if (flushTimer) clearTimeout(flushTimer);
        flushTimer = setTimeout(flushQueue, delayMs);
    }

    async function upsertDocument(collectionId, docId, data) {
        try {
            return await databases.updateDocument(
                appwriteConfig.databaseId,
                collectionId,
                docId,
                data
            );
        } catch (err) {
            if (err && (err.code === 404 || String(err.type || '').includes('not_found'))) {
                return await databases.createDocument(
                    appwriteConfig.databaseId,
                    collectionId,
                    docId,
                    data
                );
            }
            throw err;
        }
    }

    async function writeKeyToAppwrite(key, value) {
        if (!databases || isLocalOnlyKey(key)) return;
        const strVal = String(value);
        if (isBoysRecordDoc(key, strVal)) return;

        const docId = toDocId(key);
        const now = Date.now();
        setLocalTimestamp(key, now);

        if (strVal.length > CHUNK_CHAR_LIMIT) {
            const totalChunks = Math.ceil(strVal.length / CHUNK_CHAR_LIMIT);
            for (let i = 0; i < totalChunks; i++) {
                const chunkDocId = `${docId}_${i}`;
                await upsertDocument(appwriteConfig.chunksCollectionId, chunkDocId, {
                    data: strVal.slice(i * CHUNK_CHAR_LIMIT, (i + 1) * CHUNK_CHAR_LIMIT),
                    updatedAt: String(now)
                });
            }
            await upsertDocument(appwriteConfig.collectionId, docId, {
                key: key,
                value: '',
                isChunked: true,
                chunkCount: String(totalChunks),
                updatedAt: String(now),
                clientId: CLIENT_ID
            });
        } else {
            await upsertDocument(appwriteConfig.collectionId, docId, {
                key: key,
                value: strVal,
                isChunked: false,
                chunkCount: '0',
                updatedAt: String(now),
                clientId: CLIENT_ID
            });
        }
    }

    async function deleteKeyFromAppwrite(key) {
        if (!databases || isLocalOnlyKey(key)) return;
        const docId = toDocId(key);
        removeLocalTimestamp(key);
        try {
            await databases.deleteDocument(
                appwriteConfig.databaseId,
                appwriteConfig.collectionId,
                docId
            );
        } catch (err) {
            if (!(err && (err.code === 404 || String(err.type || '').includes('not_found')))) {
                throw err;
            }
        }
    }

    async function deleteDocumentById(docId) {
        try {
            await databases.deleteDocument(
                appwriteConfig.databaseId,
                appwriteConfig.collectionId,
                docId
            );
        } catch (err) {}
    }

    async function readChunkedValue(docId, chunkCount) {
        const parts = [];
        for (let i = 0; i < chunkCount; i++) {
            try {
                const doc = await databases.getDocument(
                    appwriteConfig.databaseId,
                    appwriteConfig.chunksCollectionId,
                    `${docId}_${i}`
                );
                parts.push(doc.data || '');
            } catch (e) {
                return null;
            }
        }
        return parts.join('');
    }

    async function flushQueue() {
        if (isFlushing || !databases) return;
        if (pendingUpserts.size === 0 && pendingDeletes.size === 0) return;

        isFlushing = true;
        setSyncStatus('syncing', 'جاري الحفظ في Appwrite...');

        const safetyTimer = setTimeout(() => {
            if (isFlushing) {
                setSyncStatus('offline', 'الحفظ بالخلفية (تحقق من الاتصال)');
            }
        }, 8000);

        const upserts = Array.from(pendingUpserts.entries());
        const deletes = Array.from(pendingDeletes);
        pendingUpserts.clear();
        pendingDeletes.clear();

        try {
            for (let i = 0; i < upserts.length; i += 5) {
                const batch = upserts.slice(i, i + 5);
                const results = await Promise.allSettled(batch.map(([key, value]) => writeKeyToAppwrite(key, value)));
                results.forEach((res, idx) => {
                    if (res.status === 'rejected') {
                        const [k, v] = batch[idx];
                        if (!pendingUpserts.has(k)) pendingUpserts.set(k, v);
                    }
                });
            }
            for (let i = 0; i < deletes.length; i += 5) {
                const batch = deletes.slice(i, i + 5);
                const results = await Promise.allSettled(batch.map(key => deleteKeyFromAppwrite(key)));
                results.forEach((res, idx) => {
                    if (res.status === 'rejected') {
                        pendingDeletes.add(batch[idx]);
                    }
                });
            }

            clearTimeout(safetyTimer);
            if (pendingUpserts.size === 0 && pendingDeletes.size === 0) {
                setSyncStatus('synced', 'متصل بالسحابة (Appwrite - البنات) ✓');
            } else {
                setSyncStatus('offline', 'بعض البيانات بانتظار الشبكة ↻', () => flushQueue());
            }
        } catch (err) {
            clearTimeout(safetyTimer);
            upserts.forEach(([k, v]) => {
                if (!pendingUpserts.has(k)) pendingUpserts.set(k, v);
            });
            deletes.forEach(k => pendingDeletes.add(k));
            console.warn('Appwrite flush error:', err);
            setSyncStatus('offline', 'تم الحفظ محلياً (بانتظار الشبكة) ↻', () => flushQueue());
        } finally {
            isFlushing = false;
            if (pendingUpserts.size > 0 || pendingDeletes.size > 0) {
                scheduleFlush(5000);
            }
        }
    }

    async function fetchAllDocuments() {
        const allDocs = [];
        let cursor = null;
        while (true) {
            const queries = [Appwrite.Query.limit(100)];
            if (cursor) {
                queries.push(Appwrite.Query.cursorAfter(cursor));
            }
            const res = await databases.listDocuments(
                appwriteConfig.databaseId,
                appwriteConfig.collectionId,
                queries
            );
            const docs = (res && res.documents) || [];
            allDocs.push(...docs);
            if (docs.length < 100) break;
            cursor = docs[docs.length - 1].$id;
        }
        return allDocs;
    }

    // تنظيف لمرة واحدة لأي صفوف خاصة بالبنين تسرّبت إلى جدول البنات من الذاكرة المحلية المشتركة
    async function cleanupLeakedBoysDocsOnce(docs) {
        const alreadyDone = docs.some(d => d && d.key === BOYS_LEAK_CLEANUP_FLAG && d.value === 'done');
        if (alreadyDone) return docs;

        setSyncStatus('syncing', 'جاري عزل وتنظيف بيانات البنات...');
        const toDeleteIds = [];
        const cleanDocs = [];

        for (const doc of docs) {
            if (!doc || !doc.key) continue;
            if (isOtherInstituteKey(doc.key) || isBoysRecordDoc(doc.key, doc.value)) {
                toDeleteIds.push(doc.$id);
                rawRemoveLocal(doc.key);
                memoryFallback.delete(doc.key);
                continue;
            }
            if (doc.key === 'all_student_records_index' && typeof doc.value === 'string') {
                try {
                    const list = JSON.parse(doc.value);
                    if (Array.isArray(list)) {
                        const girlsOnly = list.filter(item => {
                            if (!item) return false;
                            const inst = String(item.institute || '').toLowerCase();
                            const gender = String(item.gender || '').toLowerCase();
                            const regNum = String(item.regNum || '');
                            if (inst.includes('بنين') || inst.includes('boys')) return false;
                            if (gender === 'male' || gender === 'ذكر' || gender === 'بنين') return false;
                            if (regNum.endsWith('/ب')) return false;
                            return true;
                        });
                        if (girlsOnly.length !== list.length) {
                            const updatedStr = JSON.stringify(girlsOnly);
                            doc.value = updatedStr;
                            await writeKeyToAppwrite('all_student_records_index', updatedStr);
                        }
                    }
                } catch (e) {}
            }
            cleanDocs.push(doc);
        }

        for (let i = 0; i < toDeleteIds.length; i += 5) {
            const batch = toDeleteIds.slice(i, i + 5);
            await Promise.allSettled(batch.map(id => deleteDocumentById(id)));
        }

        await writeKeyToAppwrite(BOYS_LEAK_CLEANUP_FLAG, 'done');
        safeLocalSetItem(BOYS_LEAK_CLEANUP_FLAG, 'done');
        return cleanDocs;
    }

    let unsubscribeRealtime = null;
    let reconnectTimer = null;
    let reconnectDelayMs = 4000;

    async function applyRemoteDocument(doc, changedKeys) {
        if (!doc || !doc.key || isLocalOnlyKey(doc.key)) return;
        const key = doc.key;
        if (isBoysRecordDoc(key, doc.value)) return;
        if (doc.clientId === CLIENT_ID) return;

        const localTs = getLocalTimestamps();
        const remoteTs = Number(doc.updatedAt) || 0;
        const currentLocalVal = rawGetLocal(key);
        const currentLocalTs = Number(localTs[key]) || 0;

        if (currentLocalVal === null || remoteTs > currentLocalTs) {
            let finalVal = doc.value;
            const chunkCount = Number(doc.chunkCount) || 0;
            if (doc.isChunked && chunkCount > 0) {
                finalVal = await readChunkedValue(doc.$id, chunkCount);
            }
            if (typeof finalVal === 'string' && finalVal !== currentLocalVal) {
                safeLocalSetItem(key, finalVal);
                setLocalTimestamp(key, remoteTs || Date.now());
                changedKeys.push(key);
            } else if (typeof finalVal === 'string') {
                setLocalTimestamp(key, remoteTs || Date.now());
            }
        }
    }

    async function startCloudListener() {
        if (!client || !databases) return;
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        if (unsubscribeRealtime) {
            try { unsubscribeRealtime(); } catch (e) {}
            unsubscribeRealtime = null;
        }

        setSyncStatus('syncing', 'جاري الاتصال بـ Appwrite...');

        try {
            let docs = await fetchAllDocuments();
            reconnectDelayMs = 4000;

            docs = await cleanupLeakedBoysDocsOnce(docs);

            const changedKeys = [];
            const remoteKeys = new Set();

            for (const doc of docs) {
                if (doc && doc.key && !isLocalOnlyKey(doc.key) && !isBoysRecordDoc(doc.key, doc.value)) {
                    remoteKeys.add(doc.key);
                    await applyRemoteDocument(doc, changedKeys);
                }
            }

            if (isFirstSync) {
                isFirstSync = false;

                const localKeys = getGirlsLocalKeys();
                for (const k of localKeys) {
                    if (!isLocalOnlyKey(k) && !remoteKeys.has(k) && !pendingUpserts.has(k)) {
                        const v = rawGetLocal(k);
                        if (v !== null && !isBoysRecordDoc(k, v)) {
                            pendingUpserts.set(k, v);
                        }
                    }
                }
                if (pendingUpserts.size > 0) {
                    scheduleFlush(500);
                }
            }

            const channel = `databases.${appwriteConfig.databaseId}.collections.${appwriteConfig.collectionId}.documents`;
            unsubscribeRealtime = client.subscribe(channel, async (response) => {
                if (!response || !response.payload) return;
                const events = response.events || [];
                const doc = response.payload;
                const rtChanged = [];

                const isDelete = events.some(ev => ev.endsWith('.delete'));
                if (isDelete) {
                    const key = doc.key;
                    if (key && !isLocalOnlyKey(key) && !pendingUpserts.has(key)) {
                        if (rawGetLocal(key) !== null || memoryFallback.has(key)) {
                            rawRemoveLocal(key);
                            memoryFallback.delete(key);
                            removeLocalTimestamp(key);
                            rtChanged.push(key);
                        }
                    }
                } else {
                    await applyRemoteDocument(doc, rtChanged);
                }

                if (rtChanged.length > 0) {
                    window.dispatchEvent(new CustomEvent('cloudDataSynced', { detail: { keys: rtChanged } }));
                    setSyncStatus('has-update', 'وصلت بيانات جديدة ↻ اضغط للتحديث', () => location.reload());
                }
            });

            if (changedKeys.length > 0) {
                window.dispatchEvent(new CustomEvent('cloudDataSynced', { detail: { keys: changedKeys } }));
                setSyncStatus('has-update', 'وصلت بيانات جديدة ↻ اضغط للتحديث', () => location.reload());
                return;
            }

            if (!isFlushing && pendingUpserts.size === 0 && pendingDeletes.size === 0) {
                setSyncStatus('synced', 'متصل بالسحابة (Appwrite - البنات) ✓');
            }
        } catch (err) {
            console.warn('Appwrite sync error:', err);
            const code = err && err.code;
            if (code === 401 || code === 403) {
                setSyncStatus('offline', 'الوضع المحلي (يرجى فتح صلاحيات Collection في Appwrite)', () => startCloudListener());
            } else if (code === 404) {
                setSyncStatus('offline', 'الوضع المحلي (يرجى التأكد من جدول البنات في Appwrite)', () => startCloudListener());
            } else {
                setSyncStatus('offline', 'تعذر الاتصال بـ Appwrite ↻ اضغط للمحاولة', () => startCloudListener());
                reconnectTimer = setTimeout(() => {
                    startCloudListener();
                }, reconnectDelayMs);
                reconnectDelayMs = Math.min(reconnectDelayMs * 2, 30000);
            }
        }
    }

    startCloudListener();

    window.addEventListener('online', () => {
        startCloudListener();
        if (pendingUpserts.size > 0 || pendingDeletes.size > 0) {
            flushQueue();
        }
    });
    window.addEventListener('offline', () => {
        setSyncStatus('offline', 'الوضع المحلي (لا يوجد إنترنت)');
    });

    window.addEventListener('pagehide', () => {
        persistLocalTimestamps();
        if (pendingUpserts.size > 0 || pendingDeletes.size > 0) {
            flushQueue();
        }
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            persistLocalTimestamps();
            if (pendingUpserts.size > 0 || pendingDeletes.size > 0) {
                flushQueue();
            }
        }
    });

    const syncApi = {
        pushAllLocal: function () {
            const localKeys = getGirlsLocalKeys();
            for (const k of localKeys) {
                if (!isLocalOnlyKey(k)) {
                    const v = rawGetLocal(k);
                    if (v !== null && !isBoysRecordDoc(k, v)) pendingUpserts.set(k, v);
                }
            }
            scheduleFlush(100);
        },
        reconnect: startCloudListener
    };

    window.appwriteSync = syncApi;
    window.firebaseSync = syncApi;
})();
