(() => {
  'use strict';

  const LEGACY_STORAGE_KEY = 'frostSensi.player.v1';
  const MIGRATION_KEY = 'frostSensi.player.v1.migratedTo';
  const VIP_PLANS = {
    mensal: { label: 'Mensal', price: 35, months: 1 },
    anual: { label: 'Anual', price: 300, months: 12 }
  };
  const VIP_WHATSAPP = '554498427348';
  const pageNames = {
    inicio: 'VISÃO GERAL', perfil: 'MEU PERFIL', aparelho: 'ANÁLISE DO APARELHO',
    gerador: 'GERADOR INTELIGENTE', sensibilidades: 'MINHAS SENSIBILIDADES',
    historico: 'HISTÓRICO', comparar: 'COMPARAR CONFIGURAÇÕES', vip: 'PLANOS VIP',
    tutoriais: 'GUIAS E TUTORIAIS', central: 'CENTRAL FROST', configuracoes: 'CONFIGURAÇÕES', admin: 'ADMINISTRAÇÃO VIP'
  };
  const blankState = () => ({
    profile: { id: makeId(), name: '', nickname: '', style: 'equilibrado', avatar: '', createdAt: new Date().toISOString(), preferences: '' },
    device: { brand: '', model: '', ram: '', processor: '', dpi: '', refresh: '', os: '' },
    monthlyUsage: { period: localDateValue().slice(0, 7), generations: 0 },
    configs: [], history: [], settings: { compact: false, theme: 'dark' }, currentResult: null
  });
  let activeAccountUid = null;
  let activeStorageKey = LEGACY_STORAGE_KEY;
  let cloudReady = false;
  let cloudSyncTimer = null;
  let cloudWritePromise = Promise.resolve();
  let stateRevision = 0;
  let state = loadState(LEGACY_STORAGE_KEY);
  let currentPage = 'inicio';
  let compareIds = [];
  let googleProfile = { uid: '', displayName: '', photoURL: '', vip: null };
  let adminAllowed = false;
  let adminUsers = [];
  let adminVips = [];
  let deferredInstallPrompt = null;
  const view = document.getElementById('view');

  function makeId() {
    return (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  function normalizeState(saved) {
    const base = blankState();
    if (!saved || typeof saved !== 'object') return base;
    const currentPeriod = localDateValue().slice(0, 7);
    const savedUsage = saved.monthlyUsage;
    const currentMonthHistoryCount = (Array.isArray(saved.history) ? saved.history : []).filter(item => {
      const date = new Date(item?.createdAt || '');
      return !Number.isNaN(date.getTime()) && localDateValue(date).slice(0, 7) === currentPeriod;
    }).length;
    return {
      ...base, ...saved,
      profile: { ...base.profile, ...(saved.profile || {}) },
      device: { ...base.device, ...(saved.device || {}) },
      monthlyUsage: savedUsage?.period === currentPeriod
        ? { period: currentPeriod, generations: Math.max(0, Math.floor(Number(savedUsage.generations) || 0)) }
        : { period: currentPeriod, generations: currentMonthHistoryCount },
      configs: Array.isArray(saved.configs) ? saved.configs : [],
      history: Array.isArray(saved.history) ? saved.history : [],
      settings: { ...base.settings, ...(saved.settings || {}) }
    };
  }
  function loadState(storageKey) {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return blankState();
      return normalizeState(JSON.parse(raw));
    } catch (error) {
      console.warn('Os dados locais do Frost Sensi não puderam ser lidos.', error);
      return blankState();
    }
  }
  function persist() {
    let localSaved = true;
    try {
      localStorage.setItem(activeStorageKey, JSON.stringify(state));
    } catch (error) {
      console.error('Não foi possível salvar os dados locais.', error);
      localSaved = false;
    }
    if (activeAccountUid) {
      try { localStorage.setItem(pendingStorageKey(activeAccountUid), '1'); }
      catch (error) { console.warn('A fila local de sincronização não pôde ser atualizada.', error); }
    }
    stateRevision += 1;
    updateIdentity();
    scheduleCloudSave();
    if (!localSaved) toast(cloudReady ? 'A cópia local está cheia; tentando salvar diretamente na conta.' : 'O navegador não conseguiu salvar. Libere espaço e conecte ao Firebase.', true);
    return localSaved || Boolean(activeAccountUid && cloudReady);
  }
  function accountStorageKey(uid) { return `${LEGACY_STORAGE_KEY}.account.${encodeURIComponent(uid)}`; }
  function pendingStorageKey(uid) { return `${LEGACY_STORAGE_KEY}.pending.${encodeURIComponent(uid)}`; }
  function pendingDeletesStorageKey(uid) { return `${LEGACY_STORAGE_KEY}.deletes.${encodeURIComponent(uid)}`; }
  function hasSavedState(storageKey) {
    try { return Boolean(localStorage.getItem(storageKey)); } catch { return false; }
  }
  function hasPendingState(uid) {
    try { return localStorage.getItem(pendingStorageKey(uid)) === '1'; } catch { return false; }
  }
  function recordPendingDelete(collection, id) {
    if (!activeAccountUid) return;
    try {
      const key = pendingDeletesStorageKey(activeAccountUid);
      const pending = JSON.parse(localStorage.getItem(key) || '{"configs":[],"history":[]}');
      pending[collection] = [...new Set([...(pending[collection] || []), String(id)])];
      localStorage.setItem(key, JSON.stringify(pending));
      localStorage.setItem(pendingStorageKey(activeAccountUid), '1');
    } catch { /* A remoção ainda é mantida na cópia principal */ }
  }
  function recordClearAll() {
    if (!activeAccountUid) return;
    try {
      localStorage.setItem(pendingDeletesStorageKey(activeAccountUid), JSON.stringify({ clearAll: true, configs: [], history: [] }));
      localStorage.setItem(pendingStorageKey(activeAccountUid), '1');
    } catch { /* A cópia local continua sendo atualizada */ }
  }
  function mergePendingState(localState, remoteState) {
    const local = normalizeState(localState);
    const remote = normalizeState(remoteState);
    let pendingDeletes = {};
    try { pendingDeletes = JSON.parse(localStorage.getItem(pendingDeletesStorageKey(activeAccountUid)) || '{}'); } catch {}
    const mergeRecords = (collection, localRecords, remoteRecords) => {
      if (pendingDeletes.clearAll) return [];
      const removed = new Set(pendingDeletes[collection] || []);
      const byId = new Map();
      [...remoteRecords.filter(record => record && !removed.has(String(record.id))), ...localRecords.filter(Boolean)].forEach((record, index) => {
        const id = String(record?.id || `record-${index}`);
        byId.set(id, { ...record, id });
      });
      return [...byId.values()].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    };
    return {
      ...remote,
      profile: local.profile,
      device: local.device,
      settings: local.settings,
      currentResult: local.currentResult,
      configs: mergeRecords('configs', local.configs, remote.configs),
      history: mergeRecords('history', local.history, remote.history)
    };
  }
  function chooseInitialAccountState(uid, remoteState) {
    const key = accountStorageKey(uid);
    if (remoteState) {
      if (hasPendingState(uid) && hasSavedState(key)) return mergePendingState(loadState(key), remoteState);
      return normalizeState(remoteState);
    }
    if (hasSavedState(key)) return loadState(key);
    let migratedTo = '';
    try { migratedTo = localStorage.getItem(MIGRATION_KEY) || ''; } catch {}
    if (!migratedTo || migratedTo === uid) {
      if (!migratedTo) {
        try { localStorage.setItem(MIGRATION_KEY, uid); } catch {}
      }
      return loadState(LEGACY_STORAGE_KEY);
    }
    return blankState();
  }
  function compressAvatar(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        let scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
        for (let attempt = 0; attempt < 8; attempt++) {
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext('2d');
          if (!context) { reject(new Error('Não foi possível preparar a foto.')); return; }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const quality = Math.max(0.38, 0.76 - attempt * 0.06);
          const compressed = canvas.toDataURL('image/webp', quality);
          if (compressed.length <= 350000) { resolve(compressed); return; }
          scale *= 0.78;
        }
        reject(new Error('Não foi possível reduzir a foto para sincronizar.'));
      };
      image.onerror = () => reject(new Error('A imagem não pôde ser carregada.'));
      image.src = dataUrl;
    });
  }
  function updateCloudSyncStatus(label, stateName = 'idle') {
    const statusEl = document.getElementById('cloudSyncStatus');
    if (statusEl) {
      statusEl.textContent = label;
      statusEl.dataset.state = stateName;
    }
    const sidebarLabel = document.getElementById('sidebarDataLabel');
    const sidebarHint = document.getElementById('sidebarDataHint');
    if (sidebarLabel) sidebarLabel.textContent = stateName === 'saved' ? 'DADOS NA CONTA' : stateName === 'pending' ? 'SINCRONIZANDO' : stateName === 'error' ? 'CÓPIA LOCAL' : 'DADOS DA CONTA';
    if (sidebarHint) sidebarHint.textContent = stateName === 'saved' ? 'Firestore atualizado' : stateName === 'pending' ? 'Enviando alterações' : stateName === 'error' ? 'Firestore indisponível' : 'Entre para sincronizar';
  }
  function scheduleCloudSave() {
    if (!activeAccountUid || !cloudReady || window.FrostSensiFirebase?.uid !== activeAccountUid || !window.FrostSensiFirebase?.savePlayerData) return;
    try { localStorage.setItem(pendingStorageKey(activeAccountUid), '1'); } catch {}
    if (cloudSyncTimer) window.clearTimeout(cloudSyncTimer);
    updateCloudSyncStatus('Alterações salvas neste aparelho · sincronizando…', 'pending');
    cloudSyncTimer = window.setTimeout(() => { cloudSyncTimer = null; flushCloudSave(); }, 650);
  }
  function flushCloudSave() {
    if (cloudSyncTimer) { window.clearTimeout(cloudSyncTimer); cloudSyncTimer = null; }
    const firebaseApi = window.FrostSensiFirebase;
    if (!activeAccountUid || !cloudReady || firebaseApi?.uid !== activeAccountUid || !firebaseApi?.savePlayerData) return Promise.resolve(false);
    const uid = activeAccountUid;
    const snapshot = JSON.parse(JSON.stringify(state));
    const snapshotRevision = stateRevision;
    cloudWritePromise = cloudWritePromise.catch(() => {}).then(async () => {
      if (uid !== activeAccountUid || !cloudReady || firebaseApi.uid !== uid) return false;
      await firebaseApi.savePlayerData(snapshot);
      if (snapshotRevision === stateRevision) {
        try {
          localStorage.removeItem(pendingStorageKey(uid));
          localStorage.removeItem(pendingDeletesStorageKey(uid));
        } catch {}
      }
      if (uid === activeAccountUid && snapshotRevision === stateRevision) updateCloudSyncStatus('Sincronizado com sua conta Google', 'saved');
      return true;
    }).catch(error => {
      console.error('Não foi possível sincronizar os dados com o Firestore.', error);
      if (uid === activeAccountUid) updateCloudSyncStatus('Salvo neste aparelho · sincronização pendente', 'error');
      throw error;
    });
    return cloudWritePromise;
  }
  window.FrostSensiPrepareSignOut = flushCloudSave;
  window.FrostSensiResetSyncQueue = () => { cloudWritePromise = Promise.resolve(); };
  async function switchAccount(detail) {
    const uid = detail?.uid || '';
    if (!uid) {
      if (cloudSyncTimer) window.clearTimeout(cloudSyncTimer);
      cloudSyncTimer = null;
      activeAccountUid = null;
      activeStorageKey = LEGACY_STORAGE_KEY;
      cloudReady = false;
      updateCloudSyncStatus('Entre para sincronizar os dados da conta', 'idle');
      return;
    }
    if (uid === activeAccountUid) {
      const wasCloudReady = cloudReady;
      cloudReady = Boolean(detail.cloudReady);
      if (cloudReady && !wasCloudReady) {
        const hasPending = hasPendingState(uid);
        if (detail.playerData) state = chooseInitialAccountState(uid, detail.playerData);
        else if (hasPending) scheduleCloudSave();
        try { localStorage.setItem(activeStorageKey, JSON.stringify(state)); } catch {}
        applyTheme();
        render();
        if (hasPending) scheduleCloudSave();
      }
      if (cloudReady) {
        updateCloudSyncStatus('Sincronizado com sua conta Google', 'saved');
        if (detail.playerData === null || hasPendingState(uid)) scheduleCloudSave();
      } else updateCloudSyncStatus('Somente cópia local · Firestore indisponível', 'error');
      return;
    }
    if (activeAccountUid && cloudReady) {
      try { await flushCloudSave(); } catch { /* a cópia local já foi mantida */ }
    }
    if (cloudSyncTimer) window.clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
    activeAccountUid = uid;
    stateRevision += 1;
    activeStorageKey = accountStorageKey(uid);
    cloudReady = Boolean(detail.cloudReady);
    const hasPending = hasPendingState(uid);
    state = chooseInitialAccountState(uid, detail.cloudReady ? detail.playerData : null);
    if (typeof state.profile.avatar === 'string' && state.profile.avatar.length > 350000) {
      try { state.profile.avatar = await compressAvatar(state.profile.avatar); }
      catch { updateCloudSyncStatus('A foto está neste aparelho, mas não pôde ser preparada para a nuvem', 'error'); }
    }
    compareIds = [];
    applyTheme();
    try { localStorage.setItem(activeStorageKey, JSON.stringify(state)); } catch {}
    updateIdentity();
    updateCloudSyncStatus(cloudReady ? 'Sincronizado com sua conta Google' : 'Somente cópia local · Firestore indisponível', cloudReady ? 'saved' : 'error');
    render();
    if (cloudReady && (!detail.playerData || hasPending)) scheduleCloudSave();
  }
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  }
  function icon(name) { return `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`; }
  function initials(name) {
    const words = String(name || 'Frost Sensi').trim().split(/\s+/).filter(Boolean);
    return words.slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'FS';
  }
  function profileDisplayName() {
    return state.profile.name || googleProfile.displayName || 'Jogador';
  }
  function profilePhotoURL() {
    return state.profile.avatar || googleProfile.photoURL || '';
  }
  function avatarMarkup(size, className = '') {
    const cls = size === 'large' ? 'avatar avatar-large' : size === 'top' ? 'avatar avatar-top' : 'avatar avatar-small';
    const photo = profilePhotoURL();
    return photo
      ? `<span class="${cls} ${className}"><img class="avatar-photo" src="${esc(photo)}" alt="" referrerpolicy="no-referrer"></span>`
      : `<span class="${cls} ${className}">${initials(profileDisplayName())}</span>`;
  }
  function updateIdentity() {
    const name = profileDisplayName();
    const photo = profilePhotoURL();
    document.getElementById('sideName').textContent = name;
    document.getElementById('sideAvatar').innerHTML = photo ? `<img class="avatar-photo" src="${esc(photo)}" alt="" referrerpolicy="no-referrer">` : initials(name);
    document.getElementById('topAvatar').innerHTML = photo ? `<img class="avatar-photo" src="${esc(photo)}" alt="" referrerpolicy="no-referrer">` : initials(name);
    document.getElementById('sideAccountLabel').textContent = googleProfile.displayName ? 'Conta Google' : 'Conta local';
    document.getElementById('topAvatar').setAttribute('aria-label', `Abrir perfil de ${name}`);
  }
  function toast(message, error = false) {
    const region = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = `toast${error ? ' error' : ''}`;
    el.textContent = message;
    region.appendChild(el);
    window.setTimeout(() => el.remove(), 3200);
  }
  function formatDate(value, withTime = false) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('pt-BR', withTime ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  }
  function vipPlanName(plan) { return VIP_PLANS[plan]?.label || String(plan || 'VIP'); }
  function vipPlanPrice(plan) {
    const price = VIP_PLANS[plan]?.price;
    return typeof price === 'number' ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(price) : '';
  }
  function vipWhatsAppUrl(plan) {
    const message = `Olá! Tenho interesse no plano VIP ${vipPlanName(plan)} do Frost Sensi (${vipPlanPrice(plan)}). Pode me passar os dados para pagamento?`;
    return `https://wa.me/${VIP_WHATSAPP}?text=${encodeURIComponent(message)}`;
  }
  function pageHeader(kicker, title, desc, actions = '') {
    return `<div class="page-heading"><div><h1 tabindex="-1">${title}</h1><p>${desc}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ''}</div>`;
  }
  function emptyState(title, body, button = '', symbol = 'layers') {
    return `<div class="empty-state"><div class="empty-icon">${icon(symbol)}</div><strong>${title}</strong><p>${body}</p>${button}</div>`;
  }
  function knownOS() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS / iPadOS';
    if (/Android/i.test(ua)) return 'Android';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Mac OS|Macintosh/i.test(ua)) return 'macOS';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'Não identificado';
  }
  function screenInfo() {
    const w = Number(window.screen?.width || 0);
    const h = Number(window.screen?.height || 0);
    return w && h ? `${w} × ${h} px` : 'Indisponível';
  }
  function niceDevice() {
    return [state.device.brand, state.device.model].filter(Boolean).join(' ') || 'Aparelho não informado';
  }

  function render() {
    document.querySelectorAll('.nav-link[data-page]').forEach(el => {
      const active = el.dataset.page === currentPage;
      el.classList.toggle('active', active);
      if (active) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
      const label = el.querySelector('span:not(.central-icon):not(.nav-dot)')?.textContent.trim();
      if (label) { el.setAttribute('aria-label', label); el.setAttribute('title', label); }
    });
    document.querySelectorAll('.mini-profile[data-page]').forEach(el => el.classList.toggle('active', el.dataset.page === currentPage));
    document.getElementById('crumb').textContent = pageNames[currentPage] || 'FROST SENSI';
    updateIdentity();
    const pages = {
      inicio: renderHome, perfil: renderProfile, aparelho: renderDevice, gerador: renderGenerator,
      sensibilidades: renderConfigs, historico: renderHistory, comparar: renderCompare, vip: renderVip,
      tutoriais: renderTutorials, central: renderCentral, configuracoes: renderSettings, admin: renderAdmin
    };
    view.innerHTML = (pages[currentPage] || renderHome)();
    if (currentPage === 'comparar') refreshCompare();
    if (currentPage === 'admin') loadAdminPanel();
  }
  const sidebar = document.getElementById('sidebar');
  const mobileScrim = document.getElementById('mobileScrim');
  const menuToggle = document.getElementById('menuToggle');
  const mobileMenuQuery = window.matchMedia('(max-width: 760px)');
  function syncMobileMenu() {
    const isMobile = mobileMenuQuery.matches;
    const isOpen = isMobile && sidebar.classList.contains('open');
    sidebar.inert = isMobile && !isOpen;
    sidebar.setAttribute('aria-hidden', String(isMobile && !isOpen));
    mobileScrim.classList.toggle('show', isOpen);
    mobileScrim.setAttribute('aria-hidden', String(!isOpen));
    menuToggle.setAttribute('aria-expanded', String(isOpen));
    menuToggle.setAttribute('aria-label', isOpen ? 'Fechar menu' : 'Abrir menu');
    if (!isMobile) sidebar.classList.remove('open');
  }
  function closeMobileMenu(restoreFocus = true) {
    const wasOpen = mobileMenuQuery.matches && sidebar.classList.contains('open');
    sidebar.classList.remove('open');
    syncMobileMenu();
    if (restoreFocus && wasOpen) menuToggle.focus();
  }
  function go(page) {
    if (!pageNames[page]) return;
    if (page === 'admin' && !adminAllowed) { toast('Acesso restrito ao administrador.', true); return; }
    currentPage = page;
    closeMobileMenu(false);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    view.querySelector('h1')?.focus({ preventScroll: true });
  }

  function renderHome() {
    const total = state.history.length;
    const saved = state.configs.length;
    const feedback = state.history.filter(h => h.feedback);
    const latest = state.history[0];
    const displayName = esc(profileDisplayName());
    const vip = googleProfile.vip;
    const membership = vip ? vipState(vip) : null;
    const vipSummary = vip ? `<section class="card vip-account-banner"><span class="vip-account-mark">${icon('crown')}</span><div><strong>${esc(vipPlanName(vip.plan))} · VIP ${esc(membership.label.toLowerCase())}</strong><small>${membership.label === 'Ativa' ? `Vence em ${displayDate(vip.endDate)}` : `Início ${displayDate(vip.startDate)} · vencimento ${displayDate(vip.endDate)}`}</small></div><button class="btn" data-go="vip">Ver plano</button></section>` : '';
    return `
      <div class="welcome-banner"><div class="welcome-copy"><h1>Olá, <span>${displayName}</span>. Vamos ajustar sua mira?</h1><p>Conte como o jogo responde no seu celular. Teste um ajuste por vez e guarde só o que fizer sentido pra você.</p><button class="btn btn-primary welcome-cta" data-go="gerador">${icon('target')} Ajustar sensibilidade</button></div><img class="welcome-brand-art" src="./assets/frost-sensi-logo.png" width="1536" height="1024" decoding="async" fetchpriority="high" alt=""></div>
      ${vipSummary}
      <div class="stat-grid dashboard-stats">
        <article class="card stat-card"><div class="stat-label">Recomendações geradas ${icon('target')}</div><div class="stat-value">${total}</div><div class="stat-foot">no seu histórico</div></article>
        <article class="card stat-card"><div class="stat-label">Configurações salvas ${icon('layers')}</div><div class="stat-value">${saved}</div><div class="stat-foot">disponíveis para você</div></article>
        <article class="card stat-card"><div class="stat-label">Testes avaliados ${icon('check')}</div><div class="stat-value">${feedback.length}</div><div class="stat-foot">feedbacks registrados</div></article>
      </div>
      <div class="section-grid two-col dashboard-lower">
        <section class="card" style="padding:16px"><div class="card-head"><div><h2>Atividade recente</h2><p>Registros da sua conta</p></div><button class="btn btn-quiet" data-go="historico">Ver histórico ${icon('arrow')}</button></div>
          ${latest ? `<div class="activity-list">${state.history.slice(0, 3).map(item => `<div class="activity-row"><span class="activity-mark">${icon(item.feedback ? 'check' : 'target')}</span><span class="activity-text"><strong>Configuração ${item.feedback ? `avaliada: ${esc(item.feedback)}` : 'gerada'}</strong><small>${esc(item.deviceName || 'Aparelho não informado')} · ${formatDate(item.createdAt, true)}</small></span><span class="activity-time">${item.values?.general ?? '—'} GERAL</span></div>`).join('')}</div>` : emptyState('Sua atividade aparecerá aqui', 'Gere e teste uma configuração para começar seu histórico pessoal.', `<button class="btn" data-go="gerador">${icon('plus')} Criar primeira configuração</button>`, 'clock')}
        </section>
        <section class="card" style="padding:16px"><div class="card-head"><div><h2>Acesso rápido</h2><p>Seu aparelho e sua biblioteca</p></div></div><div class="quick-grid">
          <button class="quick-card" data-go="aparelho"><span class="quick-icon">${icon('phone')}</span><strong>Dados do aparelho</strong><small>Modelo, DPI e tela</small></button>
          <button class="quick-card" data-go="sensibilidades"><span class="quick-icon">${icon('layers')}</span><strong>Biblioteca</strong><small>${saved} configuração${saved === 1 ? '' : 'ões'} salva${saved === 1 ? '' : 's'}</small></button>
        </div></section>
      </div>
      `;
  }

  function renderProfile() {
    const p = state.profile;
    const vip = googleProfile.vip;
    const planStatus = vipState(vip);
    const planLabel = vip ? `${vipPlanName(vip.plan)} · ${planStatus.label}` : 'Gratuito';
    const planClass = vip && planStatus.label === 'Ativa' ? 'pill-green' : vip ? 'pill' : '';
    return `${pageHeader('conta pessoal', 'Meu perfil', 'Mantenha suas informações e preferências pessoais atualizadas.')}
      <div class="card profile-hero">${avatarMarkup('large')}<div class="profile-hero-copy"><h2>${esc(p.name || googleProfile.displayName || 'Seu nome de jogador')}</h2><p>${esc(p.nickname ? `@${p.nickname}` : 'Defina um apelido para personalizar seu painel')} · Conta criada ${formatDate(p.createdAt)}</p><div class="account-id">ID da conta · ${esc((googleProfile.uid || p.id).slice(0, 12).toUpperCase())}</div></div><div class="profile-badges"><span class="pill pill-muted">JOGADOR</span><span class="pill ${planClass}">${esc(planLabel)}</span></div></div>
      <div class="section-grid two-col"><section class="card" style="padding:17px"><div class="card-head"><div><h2>Informações pessoais</h2><p>Sincronizadas com sua conta Google</p></div></div><form id="profileForm"><div class="form-grid">
        <div class="field"><label for="profileName">Nome de usuário</label><input id="profileName" name="name" maxlength="40" placeholder="Como devemos chamar você?" value="${esc(p.name || googleProfile.displayName)}"></div>
        <div class="field"><label for="profileNickname">Apelido</label><input id="profileNickname" name="nickname" maxlength="24" placeholder="Seu nick no jogo" value="${esc(p.nickname)}"></div>
        <div class="field"><label for="profileStyle">Estilo de jogo</label><select id="profileStyle" name="style"><option value="equilibrado" ${p.style === 'equilibrado' ? 'selected' : ''}>Equilibrado</option><option value="rush" ${p.style === 'rush' ? 'selected' : ''}>Agressivo / rush</option><option value="precisao" ${p.style === 'precisao' ? 'selected' : ''}>Precisão / controle</option></select></div>
        <div class="field"><label for="profilePrefs">Preferências pessoais <span class="optional">(opcional)</span></label><input id="profilePrefs" name="preferences" maxlength="120" placeholder="Ex.: jogo com 3 dedos" value="${esc(p.preferences)}"></div>
        <div class="field full"><label for="avatarFile">Avatar</label><input id="avatarFile" type="file" accept="image/png,image/jpeg,image/webp"><span class="field-hint">A foto da conta Google aparece automaticamente. Uma imagem personalizada é comprimida e sincronizada com esta conta (PNG, JPG ou WebP; até 1 MB antes da compressão).</span></div>
        </div><div class="divider"></div><button class="btn btn-primary" type="submit">${icon('check')} Salvar perfil</button></form></section>
        <section class="card" style="padding:17px"><div class="card-head"><div><h2>Resumo do seu perfil</h2><p>Informações do jogador, sem dados globais</p></div></div><div class="readout"><small>DISPOSITIVO PRINCIPAL</small><strong>${esc(niceDevice())}</strong></div><div class="device-readout"><div class="readout"><small>ESTILO DE JOGO</small><strong>${esc(styleName(p.style))}</strong></div><div class="readout"><small>PLANO</small><strong>${esc(planLabel)}</strong></div><div class="readout"><small>CONFIGURAÇÕES</small><strong>${state.configs.length} salvas</strong></div><div class="readout"><small>REGISTROS</small><strong>${state.history.length} no histórico</strong></div></div><div class="divider"></div><button class="btn" data-go="aparelho">${icon('phone')} Atualizar aparelho</button></section></div>`;
  }
  function styleName(style) { return ({ rush: 'Agressivo / rush', precisao: 'Precisão / controle', equilibrado: 'Equilibrado' })[style] || 'Equilibrado'; }

  function renderDevice() {
    const d = state.device;
    const autoOS = knownOS();
    const res = screenInfo();
    const deviceKnown = Boolean(d.model || d.brand);
    const knownCount = [d.brand, d.model, d.ram, d.processor, d.dpi, d.refresh].filter(Boolean).length;
    return `${pageHeader('ferramenta do jogador', 'Análise do aparelho', 'Preencha o que souber. O navegador informa apenas dados básicos e não consegue identificar com segurança marca, modelo, RAM ou processador.')}
      <div class="device-grid"><section class="card" style="padding:17px"><div class="card-head"><div><h2>Dados do dispositivo</h2><p>Campos opcionais; não há detecção inventada</p></div><span class="pill">${knownCount} / 6 informados</span></div><form id="deviceForm"><div class="form-grid">
        <div class="field"><label for="deviceBrand">Marca</label><input id="deviceBrand" name="brand" maxlength="35" placeholder="Ex.: Samsung" value="${esc(d.brand)}"></div>
        <div class="field"><label for="deviceModel">Modelo</label><input id="deviceModel" name="model" maxlength="45" placeholder="Ex.: Galaxy A55" value="${esc(d.model)}"></div>
        <div class="field"><label for="deviceRam">Memória RAM <span class="optional">(GB)</span></label><input id="deviceRam" name="ram" type="number" min="1" max="64" step="1" placeholder="Informe se souber" value="${esc(d.ram)}"></div>
        <div class="field"><label for="deviceProcessor">Processador</label><input id="deviceProcessor" name="processor" maxlength="60" placeholder="Ex.: Snapdragon 7 Gen 3" value="${esc(d.processor)}"></div>
        <div class="field"><label for="deviceDpi">DPI configurado <span class="optional">(manual)</span></label><input id="deviceDpi" name="dpi" type="number" min="100" max="1000" placeholder="Ex.: 420" value="${esc(d.dpi)}"></div>
        <div class="field"><label for="deviceRefresh">Taxa de atualização <span class="optional">(Hz, manual)</span></label><input id="deviceRefresh" name="refresh" type="number" min="30" max="360" placeholder="Ex.: 90" value="${esc(d.refresh)}"></div>
        <div class="field full"><label for="deviceOS">Sistema operacional <span class="optional">(detectado: ${esc(autoOS)})</span></label><input id="deviceOS" name="os" maxlength="60" placeholder="Opcional: versão do sistema" value="${esc(d.os)}"></div>
        </div><div class="divider"></div><button class="btn btn-primary" type="submit">${icon('check')} Salvar dados do aparelho</button></form></section>
        <section class="card" style="padding:17px"><div class="card-head"><div><h2>Leitura deste navegador</h2><p>Dados que a página consegue observar</p></div><span class="pill pill-green">AO VIVO</span></div><div class="device-readout"><div class="readout"><small>SISTEMA DETECTADO</small><strong>${esc(autoOS)}</strong></div><div class="readout"><small>RESOLUÇÃO REPORTADA</small><strong>${esc(res)}</strong></div><div class="readout"><small>PROPORÇÃO DE PIXEL</small><strong>${Number(window.devicePixelRatio || 1).toFixed(2)}×</strong></div><div class="readout"><small>MODELO</small><strong>${deviceKnown ? esc(niceDevice()) : 'Não detectável pelo navegador'}</strong></div><div class="readout"><small>RAM / PROCESSADOR</small><strong>${d.ram ? `${esc(d.ram)} GB` : 'Informe manualmente'}${d.processor ? ` · ${esc(d.processor)}` : ''}</strong></div><div class="readout"><small>DPI / TAXA DE TELA</small><strong>${d.dpi ? `${esc(d.dpi)} DPI` : 'DPI manual'} · ${d.refresh ? `${esc(d.refresh)} Hz` : 'Hz manual'}</strong></div></div><div class="divider"></div><div class="notice-box warn"><span class="n-icon">${icon('info')}</span><div><strong>Limite da leitura automática</strong><br>A resolução e a proporção de pixels não revelam o DPI do jogo, o modelo ou a taxa de atualização real. A RAM entra no contexto do aparelho, mas não determina a sensibilidade sozinha.</div></div></section></div>
      <section class="card" style="padding:16px;margin-top:15px"><div class="card-head"><div><h2>Como os dados entram nas recomendações</h2><p>Critérios explícitos desta versão</p></div></div><div class="signal-list"><div class="signal-row"><span class="signal-dot"></span><div><strong>DPI informado</strong><small>Usado como um ajuste pequeno na regra inicial; o jogador pode revisar no teste.</small></div></div><div class="signal-row"><span class="signal-dot"></span><div><strong>RAM e processador</strong><small>Exibidos para contextualizar o aparelho; não alteram sozinhos os valores recomendados.</small></div></div><div class="signal-row"><span class="signal-dot"></span><div><strong>Resolução e taxa de tela</strong><small>Registradas como contexto e qualidade dos dados. Esta versão não assume desempenho ou latência a partir delas.</small></div></div></div></section>`;
  }

  const symptomOptions = [
    ['peito', 'Mira fica no peito'], ['passa', 'Passa da cabeça'], ['instavel', 'Mira instável'],
    ['pesada', 'Mira pesada'], ['rapida', 'Rápida demais'], ['boa', 'Está funcionando bem']
  ];
  function renderGenerator() {
    const p = state.profile, d = state.device;
    const result = state.currentResult;
    const quota = monthlyGenerationQuota();
    const symptoms = result?.symptoms || [];
    const current = result?.current || {};
    const values = result?.values || {};
    const checklist = symptomOptions.map(([key, label]) => `<label class="check-option"><input type="checkbox" name="symptoms" value="${key}" ${symptoms.includes(key) ? 'checked' : ''}><span>${label}</span></label>`).join('');
    const currentInputs = [['currentGeneral','Geral',current.general],['currentRed','Ponto vermelho',current.red],['current2x','Mira 2x',current.scope2],['current4x','Mira 4x',current.scope4],['currentAwm','AWM',current.awm],['currentLook','Olhadinha',current.look],['currentFire','Botão de disparo (%)',current.fire]];
    const resultContent = result ? renderResult(result) : `<div class="result-placeholder"><div class="empty-icon">${icon('target')}</div><strong>Nenhuma recomendação ainda</strong><p>Informe estilo e diagnóstico. O resultado mostra a regra aplicada e os dados usados.</p></div>`;
    const quotaNotice = `<div class="card generator-quota"><span class="quota-icon">${icon(quota.isVip ? 'crown' : 'target')}</span><div><strong>${quota.used}/${quota.limit} recomendações usadas · ${quota.remaining} restantes neste mês</strong><small>${quota.isVip ? 'Plano VIP ativo · cota de 25 por mês' : 'Plano grátis · cota de 5 por mês'}</small></div>${quota.isVip ? '<span class="pill pill-green">VIP</span>' : '<button class="btn btn-quiet" data-go="vip">Ver VIP</button>'}</div>`;
    return `${pageHeader('ajuste pessoal', 'Gerador de sensibilidade', 'Conte como sua mira está se comportando. A sugestão mostra a regra usada; você escolhe o que vale testar.', `<span class="pill">AJUSTE INICIAL</span>`)}
      ${quotaNotice}
      <div class="generator-layout"><section class="card generator-form"><div class="card-head"><div><h2>Contexto do jogador</h2><p>Os campos de sensibilidade atual são opcionais</p></div><span class="card-kicker">ETAPA 01 / 02</span></div><form id="generatorForm">
        <div class="form-grid"><div class="field"><label for="genStyle">Estilo de jogo</label><select id="genStyle" name="style"><option value="equilibrado" ${(p.style || 'equilibrado') === 'equilibrado' ? 'selected' : ''}>Equilibrado</option><option value="rush" ${p.style === 'rush' ? 'selected' : ''}>Agressivo / rush</option><option value="precisao" ${p.style === 'precisao' ? 'selected' : ''}>Precisão / controle</option></select></div><div class="field"><label for="genDpi">DPI manual <span class="optional">(opcional)</span></label><input id="genDpi" name="dpi" type="number" min="100" max="1000" placeholder="${d.dpi ? `Salvo: ${esc(d.dpi)}` : 'Ex.: 420'}" value="${esc(d.dpi)}"></div><div class="field"><label for="correctionStrength">Força da correção</label><select id="correctionStrength" name="correctionStrength"><option value="suave" ${(result?.correctionStrength || 'padrao') === 'suave' ? 'selected' : ''}>Suave · 60%</option><option value="padrao" ${(result?.correctionStrength || 'padrao') === 'padrao' ? 'selected' : ''}>Padrão · 100%</option><option value="forte" ${(result?.correctionStrength || 'padrao') === 'forte' ? 'selected' : ''}>Forte · 140%</option></select><span class="field-hint">Controla quanto os sintomas alteram os valores.</span></div><div class="field"><label for="firePreset">Perfil do botão de disparo</label><select id="firePreset" name="firePreset"><option value="manter" ${(result?.firePreset || 'equilibrado') === 'manter' ? 'selected' : ''}>Manter valor atual</option><option value="controle" ${(result?.firePreset || 'equilibrado') === 'controle' ? 'selected' : ''}>Controle · 44%</option><option value="equilibrado" ${(result?.firePreset || 'equilibrado') === 'equilibrado' ? 'selected' : ''}>Equilibrado · 48%</option><option value="arrasto" ${(result?.firePreset || 'equilibrado') === 'arrasto' ? 'selected' : ''}>Arrasto · 52%</option></select></div><div class="field full"><label for="genDevice">Aparelho</label><input id="genDevice" name="deviceName" maxlength="80" value="${esc(niceDevice() === 'Aparelho não informado' ? '' : niceDevice())}" placeholder="Modelo salvo em Análise do aparelho"></div>
          <div class="symptom-label">Como a mira está se comportando?</div><div class="check-list">${checklist}</div>
        </div>
        <div class="field-section-title">Sensibilidade atual <span style="color:#69829b">· opcional, escala 0–200</span></div><div class="form-grid">${currentInputs.map(([id,label,val]) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" type="number" min="0" max="200" placeholder="Sem informar" value="${val === undefined || val === null ? '' : esc(val)}"></div>`).join('')}</div>
        <div class="divider"></div><div class="notice-box"><span class="n-icon">${icon('info')}</span><div><strong>Sem números aleatórios nem IA declarada.</strong><br>RAM não entra como fator isolado. A regra usa estilo, sintomas, faixa de DPI e a força escolhida. O perfil de disparo só define o valor sugerido quando você não informa um valor atual. Teste no treinamento antes de substituir sua configuração.</div></div><div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" type="submit">${icon('spark')} Gerar recomendação</button><button class="btn" type="button" data-action="clear-generator">Limpar diagnóstico</button></div>
      </form></section>
      <aside class="generator-aside"><section class="card result-panel"><div class="card-head"><div><h2>Resultado da análise</h2><p>${result ? formatDate(result.createdAt, true) : 'Aguardando seus dados'}</p></div>${result ? '<span class="pill pill-green">GERADO</span>' : ''}</div>${resultContent}</section>
        <section class="card algorithm-card"><div class="card-head" style="margin-bottom:8px"><h3>Regra de ajuste</h3><span class="card-kicker">REVISÁVEL</span></div><div class="algorithm-rule"><b>+7</b><span>Mira fica no peito → ajuste inicial para cima</span></div><div class="algorithm-rule"><b>−8</b><span>Passa da cabeça → ajuste inicial para baixo</span></div><div class="algorithm-rule"><b>−5 / +6</b><span>Instável / pesada → correção moderada</span></div><div class="algorithm-rule"><b>−7</b><span>Rápida demais → correção para baixo</span></div><p>Limites aplicados de 0 a 200. As regras são pontos de partida, não promessa de desempenho.</p></section></aside></div>`;
  }
  function renderResult(r) {
    const names = [['general','Geral'],['red','Ponto vermelho'],['scope2','Mira 2x'],['scope4','Mira 4x'],['awm','AWM'],['look','Olhadinha'],['fire','Botão de disparo']];
    const confidence = r.confidence || 40;
    const feedbackLabel = r.feedback ? `Avaliação: ${r.feedback}` : 'Depois de testar, como foi?';
    return `<div class="sensi-list">${names.map(([key,label]) => `<div class="sensi-item"><small>${label.toUpperCase()}</small><strong>${esc(r.values?.[key] ?? '—')}${key === 'fire' ? '%' : ''}</strong></div>`).join('')}</div>
      <div class="confidence-meter"><span class="micro">Dados</span><span class="confidence-track"><span style="width:${confidence}%"></span></span><span class="confidence-label">${confidence}%</span></div>
      <div class="result-reason"><strong>Por que estes valores?</strong><br>${esc(r.reason || 'Regras iniciais do estilo selecionado e dos sintomas marcados.')}<br><br><strong>Observe no treino:</strong> ${esc(r.observation || 'Faça uma sequência curta e veja se a mira para no alvo.')}</div>
      <div class="result-test"><h4>${esc(feedbackLabel)}</h4><div class="feedback-actions">${['melhorou','igual','piorou'].map(x => `<button class="feedback-btn ${r.feedback === x ? 'selected' : ''}" data-feedback="${x}">${x === 'melhorou' ? 'Melhorou' : x === 'igual' ? 'Ficou igual' : 'Piorou'}</button>`).join('')}</div><div class="micro" style="margin-top:7px">Seu feedback orienta sua revisão; não treina um modelo automático.</div></div>
      <div class="result-actions"><button class="btn btn-primary" data-action="save-current">${icon('plus')} Salvar configuração</button><button class="btn" data-action="refine">Revisar ajuste</button></div>`;
  }

  function clamp(value, min = 0, max = 200) { return Math.max(min, Math.min(max, Math.round(value))); }
  function numberOrNull(value) { if (value === '' || value === null || value === undefined) return null; const n = Number(value); return Number.isFinite(n) ? n : null; }
  function calcRecommendation(form) {
    const data = new FormData(form);
    const style = data.get('style') || 'equilibrado';
    const symptoms = data.getAll('symptoms');
    let symptomDelta = 0;
    let dpiDelta = 0;
    const reasons = [];
    const adjustmentMap = { peito: [7, 'mira no peito (+7)'], passa: [-8, 'passa da cabeça (−8)'], instavel: [-5, 'instabilidade (−5)'], pesada: [6, 'mira pesada (+6)'], rapida: [-7, 'mira rápida (−7)'] };
    symptoms.forEach(s => { if (adjustmentMap[s]) { symptomDelta += adjustmentMap[s][0]; reasons.push(adjustmentMap[s][1]); } });
    const dpi = numberOrNull(data.get('dpi')) ?? numberOrNull(state.device.dpi);
    if (dpi !== null && dpi > 520) { dpiDelta -= 4; reasons.push('DPI acima de 520 (−4)'); }
    if (dpi !== null && dpi < 300) { dpiDelta += 4; reasons.push('DPI abaixo de 300 (+4)'); }
    const correctionStrength = ['suave', 'padrao', 'forte'].includes(data.get('correctionStrength')) ? data.get('correctionStrength') : 'padrao';
    const strengthScale = { suave: 0.6, padrao: 1, forte: 1.4 }[correctionStrength];
    const delta = Math.round(symptomDelta * strengthScale) + dpiDelta;
    const firePreset = ['manter', 'controle', 'equilibrado', 'arrasto'].includes(data.get('firePreset')) ? data.get('firePreset') : 'equilibrado';
    const firePresetValues = { controle: 44, equilibrado: 48, arrasto: 52 };
    const bases = { rush: 162, equilibrado: 149, precisao: 135 };
    const baseline = bases[style] ?? bases.equilibrado;
    const baseGeneral = numberOrNull(data.get('currentGeneral')) ?? baseline;
    const currentMap = {
      general: ['currentGeneral', 0], red: ['currentRed', -8], scope2: ['current2x', -20], scope4: ['current4x', -34], awm: ['currentAwm', -55], look: ['currentLook', -5], fire: ['currentFire', null]
    };
    const current = {};
    const values = {};
    for (const [key, [field, offset]] of Object.entries(currentMap)) {
      const n = numberOrNull(data.get(field));
      current[key] = n;
      if (key === 'fire') values[key] = clamp(n ?? (firePreset === 'manter' ? 48 : firePresetValues[firePreset]), 0, 100);
      else if (n !== null) values[key] = clamp(n + delta);
      else values[key] = clamp(baseGeneral + offset + delta);
    }
    const hasCurrent = Object.values(current).some(v => v !== null);
    const strengthLabel = { suave: 'suave (60%)', padrao: 'padrão (100%)', forte: 'forte (140%)' }[correctionStrength];
    const fireLabel = { manter: 'manter valor atual (48% como base se não foi informado)', controle: 'controle (44%)', equilibrado: 'equilibrado (48%)', arrasto: 'arrasto (52%)' }[firePreset];
    const reason = `${hasCurrent ? 'Valores atuais informados recebem o ajuste do diagnóstico.' : `Base ${styleName(style).toLowerCase()} (${baseline} na sensibilidade geral).`} ${reasons.length ? `Ajustes: ${reasons.join('; ')}; força ${strengthLabel}, total aplicado ${delta > 0 ? '+' : ''}${delta}.` : symptoms.includes('boa') ? `Você informou que a mira está funcionando bem; nenhuma correção por comportamento foi aplicada (força ${strengthLabel}).` : `Nenhum ajuste por sintoma foi aplicado (força ${strengthLabel}).`} ${dpi === null ? 'Sem DPI manual, nenhuma correção de DPI foi aplicada.' : `DPI considerado: ${dpi}.`} Perfil do botão: ${fireLabel}${current.fire !== null ? `; valor atual informado (${current.fire}%) mantido` : ''}.`;
    const observed = symptoms.includes('peito') ? 'Veja se a mira sobe até a cabeça sem ultrapassar.' : symptoms.includes('passa') || symptoms.includes('rapida') ? 'Veja se consegue parar no alvo sem ultrapassar.' : symptoms.includes('instavel') ? 'Observe se a mira fica mais estável ao acompanhar um alvo.' : symptoms.includes('pesada') ? 'Veja se pequenos movimentos alcançam o alvo sem esforço excessivo.' : 'Compare um grupo curto de puxadas com sua configuração anterior.';
    const inputsAvailable = [state.device.model, state.device.ram, state.device.processor, state.device.refresh, state.device.dpi, state.device.brand, data.get('deviceName')].filter(Boolean).length;
    const confidence = Math.min(93, 40 + Math.min(25, inputsAvailable * 5) + (symptoms.length ? 12 : 0) + (hasCurrent ? 10 : 0) + (dpi !== null ? 6 : 0));
    return {
      id: makeId(), createdAt: new Date().toISOString(), name: 'Recomendação Frost', style, symptoms,
      current, values, dpi, deviceName: String(data.get('deviceName') || niceDevice()), reason, observation: observed,
      confidence, feedback: null, correctionStrength, firePreset, source: 'Heurística local Frost v1'
    };
  }

  function renderConfigs() {
    const configs = state.configs;
    const cards = configs.map(c => `<article class="card config-card ${c.favorite ? 'favorite' : ''}"><div class="config-title-row"><div><h3>${esc(c.name || 'Configuração sem nome')}</h3><p>${formatDate(c.createdAt)} · ${esc(styleName(c.style))}</p></div><button class="favorite-star" data-action="favorite" data-id="${esc(c.id)}" aria-label="${c.favorite ? 'Remover dos favoritos' : 'Marcar favorita'}">${c.favorite ? '★' : '☆'}</button></div><div class="config-values">${[['G',c.values?.general],['V',c.values?.red],['2x',c.values?.scope2],['4x',c.values?.scope4],['AWM',c.values?.awm],['OLH',c.values?.look],['DISP',c.values?.fire]].map(([l,v]) => `<span class="mini-value">${l} <b>${esc(v ?? '—')}${l === 'DISP' ? '%' : ''}</b></span>`).join('')}</div><div class="config-actions"><button class="btn btn-primary" data-action="use-config" data-id="${esc(c.id)}">Carregar</button><button class="btn" data-action="edit-config" data-id="${esc(c.id)}">Editar valores</button><button class="btn" data-action="rename-config" data-id="${esc(c.id)}">Renomear</button><button class="btn btn-danger" data-action="delete-config" data-id="${esc(c.id)}" aria-label="Excluir configuração">Excluir</button></div></article>`).join('');
    return `${pageHeader('sua biblioteca', 'Minhas sensibilidades', 'Guarde ajustes, volte a eles e compare o que você mudou.', `<button class="btn btn-primary" data-go="gerador">${icon('plus')} Nova configuração</button>`)}
      <div class="notice-box" style="margin-bottom:14px"><span class="n-icon">${icon('info')}</span><div>Suas configurações são separadas por conta e sincronizadas com o Firestore. Você pode editar os valores manualmente a qualquer momento.</div></div>
      ${configs.length ? `<div class="config-list">${cards}</div>` : emptyState('Sua biblioteca está vazia', 'Gere uma configuração e salve o resultado para encontrá-lo aqui.', `<button class="btn btn-primary" data-go="gerador">${icon('target')} Abrir gerador</button>`)}`;
  }

  function renderHistory() {
    const rows = state.history.map(h => `<tr><td>${formatDate(h.createdAt)}<small>${new Date(h.createdAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</small></td><td>${esc(h.deviceName || 'Aparelho não informado')}<small>${h.dpi ? `${esc(h.dpi)} DPI` : 'DPI não informado'}</small></td><td>${esc(styleName(h.style))}<small>${esc((h.symptoms || []).map(symptomLabel).join(', ') || 'Sem sintomas marcados')}</small></td><td class="num">${esc(h.values?.general ?? '—')} / ${esc(h.values?.red ?? '—')} / ${esc(h.values?.scope2 ?? '—')} / ${esc(h.values?.scope4 ?? '—')}</td><td>${h.feedback ? `<span class="pill ${h.feedback === 'melhorou' ? 'pill-green' : 'pill-muted'}">${esc(h.feedback)}</span>` : '<span class="muted">Sem avaliação</span>'}</td><td><button class="icon-button" data-action="delete-history" data-id="${esc(h.id)}" aria-label="Excluir registro">×</button></td></tr>`).join('');
    const evaluated = state.history.filter(h => h.feedback);
    const yes = evaluated.filter(h => h.feedback === 'melhorou').length;
    return `${pageHeader('registros pessoais', 'Histórico', 'Gerações e avaliações feitas por você, com exclusão individual dos registros.')}
      <div class="stat-grid" style="margin-bottom:14px"><article class="card stat-card"><div class="stat-label">Gerações</div><div class="stat-value">${state.history.length}</div><div class="stat-foot">registros pessoais</div></article><article class="card stat-card"><div class="stat-label">Salvas</div><div class="stat-value">${state.configs.length}</div><div class="stat-foot">na biblioteca</div></article><article class="card stat-card"><div class="stat-label">Testadas</div><div class="stat-value">${evaluated.length}</div><div class="stat-foot">com avaliação</div></article><article class="card stat-card"><div class="stat-label">Melhoraram</div><div class="stat-value">${yes}</div><div class="stat-foot">relatadas por você</div></article></div>
      <section class="card" style="padding:15px"><div class="card-head"><div><h2>Registros de recomendação</h2><p>Valores: Geral / Ponto vermelho / Mira 2x / Mira 4x</p></div><span class="pill pill-muted">${state.history.length} REGISTROS</span></div>${state.history.length ? `<div class="history-table-wrap"><table class="history-table"><thead><tr><th>Data</th><th>Aparelho / DPI</th><th>Estilo / diagnóstico</th><th>Valores</th><th>Resultado</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState('Ainda não há registros', 'Quando gerar uma recomendação, seus valores e diagnóstico aparecerão aqui.', `<button class="btn" data-go="gerador">Gerar primeira recomendação</button>`, 'clock')}</section>`;
  }
  function symptomLabel(key) { return (symptomOptions.find(x => x[0] === key) || [key,key])[1]; }

  function renderCompare() {
    if (!compareIds.length && state.configs.length > 1) compareIds = [state.configs[0].id, state.configs[1].id];
    const options = state.configs.map(c => `<option value="${esc(c.id)}">${esc(c.name)} · ${formatDate(c.createdAt)}</option>`).join('');
    const a = state.configs.find(c => c.id === compareIds[0]);
    const b = state.configs.find(c => c.id === compareIds[1]);
    const rows = a && b ? [['Geral','general'],['Ponto vermelho','red'],['Mira 2x','scope2'],['Mira 4x','scope4'],['AWM','awm'],['Olhadinha','look'],['Botão de disparo','fire']].map(([label,key]) => {
      const av = Number(a.values?.[key] ?? 0), bv = Number(b.values?.[key] ?? 0), diff = bv - av;
      return `<div class="compare-cell"><h4>${label.toUpperCase()}</h4><div class="compare-numbers"><span class="old">${esc(a.values?.[key] ?? '—')}</span><span class="muted">→</span><span class="new">${esc(b.values?.[key] ?? '—')}</span><span class="diff ${diff > 0 ? 'up' : diff < 0 ? 'down' : 'same'}">${diff > 0 ? '+' : ''}${diff}${key === 'fire' ? ' pp' : ''}</span></div></div>`;
    }).join('') : '';
    return `${pageHeader('ferramenta pessoal', 'Comparar configurações', 'Veja as diferenças lado a lado. A comparação mostra mudanças numéricas e não declara uma opção vencedora.')}
      <section class="card" style="padding:17px"><div class="card-head"><div><h2>Escolha duas configurações salvas</h2><p>A ordem define a comparação: anterior → nova</p></div></div>${state.configs.length < 2 ? emptyState('Você precisa de duas configurações salvas', 'Salve duas configurações na biblioteca para comparar valores e feedback.', `<button class="btn btn-primary" data-go="sensibilidades">Abrir biblioteca</button>`, 'compare') : `<div class="compare-selects"><div class="field"><label for="compareA">Configuração anterior</label><select id="compareA">${options}</select></div><div class="field"><label for="compareB">Configuração nova</label><select id="compareB">${options}</select></div></div><div class="compare-vs">ANTERIOR &nbsp;→&nbsp; NOVA</div><div id="compareResult">${rows ? `<div class="compare-grid">${rows}</div><div class="compare-note">“${esc(a.name)}” · ${formatDate(a.createdAt)} → “${esc(b.name)}” · ${formatDate(b.createdAt)}. Valores maiores ou menores não indicam melhor desempenho por si só.</div>` : ''}</div>`}</section>`;
  }
  function refreshCompare() {
    const sa = document.getElementById('compareA'), sb = document.getElementById('compareB');
    if (!sa || !sb || state.configs.length < 2) return;
    if (!compareIds[0] || !state.configs.some(c => c.id === compareIds[0])) compareIds[0] = state.configs[0].id;
    if (!compareIds[1] || !state.configs.some(c => c.id === compareIds[1]) || compareIds[1] === compareIds[0]) compareIds[1] = state.configs.find(c => c.id !== compareIds[0])?.id || state.configs[0].id;
    sa.value = compareIds[0]; sb.value = compareIds[1];
  }
  function updateCompare() {
    const sa = document.getElementById('compareA'), sb = document.getElementById('compareB');
    if (!sa || !sb) return;
    compareIds = [sa.value, sb.value];
    const a = state.configs.find(c => c.id === sa.value), b = state.configs.find(c => c.id === sb.value);
    const dest = document.getElementById('compareResult');
    if (!a || !b) return;
    const fields = [['Geral','general'],['Ponto vermelho','red'],['Mira 2x','scope2'],['Mira 4x','scope4'],['AWM','awm'],['Olhadinha','look'],['Botão de disparo','fire']];
    const rows = fields.map(([label,key]) => { const av=Number(a.values?.[key] ?? 0),bv=Number(b.values?.[key] ?? 0),diff=bv-av; return `<div class="compare-cell"><h4>${label.toUpperCase()}</h4><div class="compare-numbers"><span class="old">${esc(a.values?.[key] ?? '—')}</span><span class="muted">→</span><span class="new">${esc(b.values?.[key] ?? '—')}</span><span class="diff ${diff>0?'up':diff<0?'down':'same'}">${diff>0?'+':''}${diff}${key==='fire'?' pp':''}</span></div></div>`; }).join('');
    dest.innerHTML = `<div class="compare-grid">${rows}</div><div class="compare-note">“${esc(a.name)}” · ${formatDate(a.createdAt)} → “${esc(b.name)}” · ${formatDate(b.createdAt)}. Valores maiores ou menores não indicam melhor desempenho por si só.</div>`;
  }

  function renderVip() {
    const vip = googleProfile.vip;
    const currentPlan = vip ? `<section class="card" style="padding:17px;margin-bottom:14px"><div class="card-head"><div><h2>Seu plano atual</h2><p>Registro associado à sua conta Google</p></div><span class="pill ${vipState(vip).className}">${vipState(vip).label}</span></div><div class="device-readout"><div class="readout"><small>PLANO</small><strong>${esc(vipPlanName(vip.plan))} · ${esc(vipPlanPrice(vip.plan))}</strong></div><div class="readout"><small>INÍCIO</small><strong>${displayDate(vip.startDate)}</strong></div><div class="readout"><small>VENCIMENTO</small><strong>${displayDate(vip.endDate)}</strong></div></div></section>` : '';
    const planCards = Object.entries(VIP_PLANS).map(([key, plan]) => `<article class="card vip-offer-card"><div class="vip-offer-top"><span class="pill">PLANO ${esc(plan.label.toUpperCase())}</span><span class="vip-offer-duration">${plan.months === 1 ? '1 mês' : '12 meses'}</span></div><div class="vip-offer-price">${esc(vipPlanPrice(key))}<small> / ${plan.months === 1 ? 'mês' : 'ano'}</small></div><p>Período ${plan.months === 1 ? 'mensal' : 'anual'} com até 25 recomendações geradas por mês enquanto o VIP estiver ativo.</p><a class="btn btn-primary vip-whatsapp-button" href="${vipWhatsAppUrl(key)}" target="_blank" rel="noopener noreferrer">Falar no WhatsApp</a></article>`).join('');
    return `${pageHeader('planos VIP', 'Escolha seu plano', 'Selecione um período e fale conosco pelo WhatsApp para combinar o pagamento.')}
      ${currentPlan}
      <div class="vip-offers-grid">${planCards}</div>
      <div class="notice-box warn vip-local-note"><span class="n-icon" aria-hidden="true">i</span><div><strong>A ativação é confirmada manualmente.</strong> O botão abre uma conversa com o plano escolhido e o valor preenchidos. Depois do pagamento, o administrador registra o VIP no painel.</div></div>`;
  }

  function renderTutorials() {
    const guides = [
      ['01','Prepare o perfil','Adicione seus dados pessoais e o aparelho que você usa. Campos que o navegador não consegue ler ficam para preenchimento manual.',['Informe modelo e RAM se souber.','Registre o DPI configurado no celular.','Escolha o estilo de jogo que combina com você.']],
      ['02','Use o gerador','Selecione os sintomas que descrevem sua mira e, se quiser, preencha seus valores atuais.',['Marque apenas sintomas que percebeu.','Leia os ajustes e o motivo de cada valor.','Salve a recomendação se quiser comparar depois.']],
      ['03','Teste com método','Mude uma variável por rodada para saber o que influenciou sua sensação.',['Teste no modo de treinamento.','Faça uma série curta com a mesma arma e distância.','Evite trocar várias categorias de uma vez.']],
      ['04','Registre seu resultado','Seu feedback fica associado à geração e ajuda você a revisar tentativas anteriores.',['Marque melhorou, igual ou piorou.','Compare os valores anteriores e novos.','O registro não treina automaticamente um modelo.']]
    ];
    return `${pageHeader('central de aprendizado', 'Guias e tutoriais', 'Orientações práticas para conhecer as ferramentas e testar configurações com consistência.')}
      <div class="notice-box" style="margin-bottom:14px"><span class="n-icon">${icon('info')}</span><div>Os guias escritos estão disponíveis. Os vídeos cinematográficos e tutoriais em vídeo do briefing ainda precisam ser produzidos e adicionados ao projeto.</div></div><div class="guide-grid">${guides.map(([n,title,desc,steps]) => `<article class="card guide-card"><div class="guide-number">${n}</div><h3>${title}</h3><p>${desc}</p><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol></article>`).join('')}</div>
      <section class="card" style="padding:15px;margin-top:13px"><div class="card-head"><div><h2>Identidade e créditos</h2><p>Créditos informados para esta edição do Frost Sensi</p></div></div><div class="credit-list"><div class="credit-item"><small>Patrocínio</small><strong>Egoísta</strong></div><div class="credit-item"><small>Patrocínio</small><strong>Rick</strong></div><div class="credit-item"><small>Criador</small><strong>Oliver Manoel</strong></div><div class="credit-item"><small>Parceria</small><strong>Pegasus Websites</strong></div></div></section>`;
  }

  function renderCentral() {
    const filled = [state.profile.name, state.device.brand, state.device.model, state.device.ram, state.device.processor, state.device.dpi, state.device.refresh].filter(Boolean).length;
    const max = 7;
    const score = Math.min(100, Math.round(filled / max * 100));
    const feedbackCount = state.history.filter(h => h.feedback).length;
    const rated = state.history.filter(h => h.feedback === 'melhorou').length;
    const recent = state.history.slice(0, 4);
    return `${pageHeader('análise individual', 'Central Frost', 'Visão individual das suas informações e recomendações. Não exibe dados de outros jogadores.')}
      <div class="card central-hero"><div class="central-emblem">F</div><div class="central-hero-copy"><h2>Central Frost · visão do jogador</h2><p>Este painel resume a cobertura dos dados disponíveis e o histórico da sua conta.</p></div><button class="btn btn-primary" data-go="gerador">Nova recomendação ${icon('arrow')}</button></div>
      <div class="section-grid two-col"><section class="card confidence-card"><div class="card-head"><div><h2>Cobertura dos dados</h2><p>Representa informações preenchidas, não chance de acertar ou garantia de desempenho</p></div><span class="pill">DADOS</span></div><div class="confidence-score">${score}<small> / 100</small></div><div class="meter"><span style="width:${score}%"></span></div><div class="confidence-details">${[['✓',Boolean(state.profile.name),'Perfil de jogador'],['✓',Boolean(state.device.model || state.device.brand),'Marca ou modelo'],['✓',Boolean(state.device.ram),'RAM informada'],['✓',Boolean(state.device.processor),'Processador informado'],['✓',Boolean(state.device.dpi),'DPI informado'],['✓',feedbackCount>0,'Feedback de teste']].map(([mark,ok,label]) => `<div class="confidence-detail ${ok?'':'missing'}"><span>${ok ? mark : '○'}</span><span>${label} ${ok ? '· preenchido' : '· pendente'}</span></div>`).join('')}</div></section>
      <section class="card" style="padding:16px"><div class="card-head"><div><h2>Resumo das avaliações</h2><p>Somente feedback que você registrou</p></div></div>${feedbackCount ? `<div class="stat-grid" style="grid-template-columns:repeat(2,1fr)"><article class="card stat-card"><div class="stat-label">Melhorou</div><div class="stat-value">${rated}</div><div class="stat-foot">relato pessoal</div></article><article class="card stat-card"><div class="stat-label">Avaliadas</div><div class="stat-value">${feedbackCount}</div><div class="stat-foot">total de avaliações</div></article></div><div class="notice-box" style="margin-top:12px">O sistema guarda suas avaliações para consulta. Nesta versão, elas não atualizam automaticamente a fórmula de recomendação.</div>` : emptyState('Sem avaliações ainda', 'Avalie o resultado após testar uma configuração no modo de treinamento.', `<button class="btn" data-go="gerador">Ir para o gerador</button>`, 'spark')}</section></div>
      <section class="card" style="padding:16px;margin-top:14px"><div class="card-head"><div><h2>Ajustes recentes</h2><p>Seus últimos registros, sem agregação com outros jogadores</p></div><button class="btn btn-quiet" data-go="historico">Ver histórico ${icon('arrow')}</button></div>${recent.length ? `<div class="activity-list">${recent.map(h => `<div class="activity-row"><span class="activity-mark">${icon('target')}</span><span class="activity-text"><strong>${esc(h.name || 'Recomendação Frost')} · geral ${esc(h.values?.general ?? '—')}</strong><small>${esc(h.deviceName || 'Aparelho não informado')} · ${formatDate(h.createdAt, true)}</small></span><span class="pill ${h.feedback==='melhorou'?'pill-green':'pill-muted'}">${esc(h.feedback || 'sem avaliação')}</span></div>`).join('')}</div>` : emptyState('Nenhum ajuste registrado', 'Gere uma recomendação para criar seu primeiro registro individual.', `<button class="btn" data-go="gerador">Abrir gerador</button>`)}</section>`;
  }

  function localDateValue(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  function vipState(vip) {
    if (!vip) return { label: 'Sem VIP', className: 'pill-muted' };
    const today = localDateValue();
    if (vip.startDate > today) return { label: 'Agendada', className: 'pill' };
    if (vip.endDate && vip.endDate >= today) return { label: 'Ativa', className: 'pill-green' };
    return { label: 'Expirada', className: 'pill-muted' };
  }
  function monthlyGenerationQuota() {
    const period = localDateValue().slice(0, 7);
    const isVip = Boolean(googleProfile.vip && vipState(googleProfile.vip).label === 'Ativa');
    const usage = state.monthlyUsage?.period === period ? Math.max(0, Number(state.monthlyUsage.generations) || 0) : 0;
    return { period, used: usage, limit: isVip ? 25 : 5, isVip, remaining: Math.max(0, (isVip ? 25 : 5) - usage) };
  }
  function displayDate(value) {
    if (!value) return '—';
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value);
  }
  function calculateVipEndDate(plan, startDate) {
    const months = VIP_PLANS[plan]?.months;
    const match = String(startDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!months || !match) return '';
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const day = Number(match[3]);
    const totalMonths = year * 12 + monthIndex + months;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = totalMonths % 12;
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    return localDateValue(new Date(targetYear, targetMonth, Math.min(day, lastDay)));
  }
  function adminRows() {
    const vipsByUid = new Map(adminVips.map(vip => [vip.uid, vip]));
    const userIds = new Set(adminUsers.map(user => user.uid));
    const rows = adminUsers.map(user => ({ ...user, vip: vipsByUid.get(user.uid) || null }));
    adminVips.filter(vip => !userIds.has(vip.uid)).forEach(vip => rows.push({ uid: vip.uid, displayName: 'Conta não encontrada', email: '—', vip }));
    return rows;
  }
  function renderAdminStats() {
    const el = document.getElementById('adminStats');
    if (!el) return;
    const rows = adminRows();
    const active = rows.filter(row => vipState(row.vip).label === 'Ativa');
    const endLimit = new Date(); endLimit.setDate(endLimit.getDate() + 7);
    const limitValue = localDateValue(endLimit);
    const expiring = active.filter(row => row.vip?.endDate && row.vip.endDate <= limitValue).length;
    el.innerHTML = `<article class="card stat-card"><div class="stat-label">Contas registradas</div><div class="stat-value">${adminUsers.length}</div><div class="stat-foot">já entraram no Frost Sensi</div></article><article class="card stat-card"><div class="stat-label">VIPs ativos</div><div class="stat-value">${active.length}</div><div class="stat-foot">planos mensal e anual</div></article><article class="card stat-card"><div class="stat-label">Vencem em até 7 dias</div><div class="stat-value">${expiring}</div><div class="stat-foot">renovação precisa ser manual</div></article>`;
  }
  function renderAdminRows() {
    const body = document.getElementById('vipTableBody');
    if (!body) return;
    const query = String(document.getElementById('vipSearch')?.value || '').trim().toLocaleLowerCase('pt-BR');
    const rows = adminRows().filter(row => `${row.displayName || ''} ${row.email || ''} ${vipPlanName(row.vip?.plan)}`.toLocaleLowerCase('pt-BR').includes(query));
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="7"><div class="admin-empty">${adminUsers.length ? 'Nenhum resultado para essa busca.' : 'Ainda não há contas registradas. Os jogadores aparecem depois de entrar com Google.'}</div></td></tr>`;
      return;
    }
    body.innerHTML = rows.map(row => {
      const vip = row.vip;
      const status = vipState(vip);
      return `<tr><td><strong>${esc(row.displayName || 'Jogador')}</strong></td><td>${esc(row.email || '—')}</td><td><span class="pill ${status.className}">${status.label}</span></td><td>${esc(vip ? `${vipPlanName(vip.plan)} · ${vipPlanPrice(vip.plan)}` : '—')}</td><td>${displayDate(vip?.startDate)}</td><td>${displayDate(vip?.endDate)}</td><td class="admin-row-actions"><button class="btn btn-quiet" type="button" data-action="edit-vip" data-id="${esc(row.uid)}">${vip ? 'Editar' : 'Adicionar VIP'}</button>${vip ? `<button class="btn btn-danger" type="button" data-action="remove-vip" data-id="${esc(row.uid)}">Remover</button>` : ''}</td></tr>`;
    }).join('');
  }
  function renderAdmin() {
    const today = localDateValue();
    return `${pageHeader('ACESSO RESTRITO', 'Administração VIP', 'Escolha o plano mensal ou anual; o vencimento é calculado automaticamente pela data de início.')}
      <div class="stat-grid admin-stats" id="adminStats"><article class="card stat-card"><div class="stat-label">Contas registradas</div><div class="stat-value">—</div><div class="stat-foot">carregando</div></article><article class="card stat-card"><div class="stat-label">VIPs ativos</div><div class="stat-value">—</div><div class="stat-foot">carregando</div></article><article class="card stat-card"><div class="stat-label">Vencem em até 7 dias</div><div class="stat-value">—</div><div class="stat-foot">carregando</div></article></div>
      <section class="card admin-vip-form"><div class="card-head"><div><h2>Conceder ou ajustar VIP</h2><p>Escolha uma conta, selecione o plano e defina o início. O vencimento será preenchido sozinho.</p></div><span class="pill">ADMIN</span></div><form id="vipForm"><div class="form-grid admin-form-grid"><div class="field"><label for="vipUser">Jogador</label><select id="vipUser" name="uid" required><option value="">Carregando contas…</option></select></div><div class="field"><label for="vipPlan">Plano</label><select id="vipPlan" name="plan" required><option value="">Selecione um plano</option><option value="mensal">Mensal · R$ 35,00</option><option value="anual">Anual · R$ 300,00</option></select></div><div class="field"><label for="vipStartDate">Início</label><input id="vipStartDate" name="startDate" type="date" required value="${today}"></div><div class="field"><label for="vipEndDate">Vencimento calculado</label><input id="vipEndDate" name="endDate" type="date" readonly><span class="field-hint">Calculado conforme o plano selecionado.</span></div></div><div class="admin-form-actions"><button class="btn btn-primary" type="submit">Salvar VIP</button><button class="btn" type="button" data-action="clear-vip-form">Limpar formulário</button></div></form><p class="micro" id="adminDataStatus" role="status" aria-live="polite">Carregando contas e planos do Firestore…</p></section>
      <section class="card admin-vip-list"><div class="card-head"><div><h2>Contas e planos VIP</h2><p>Inclui VIP ativo, agendado, vencido e contas sem VIP.</p></div><button class="btn btn-quiet" type="button" data-action="refresh-admin">Atualizar lista ${icon('arrow')}</button></div><div class="field admin-search"><label for="vipSearch">Buscar por nome, e-mail ou plano</label><input id="vipSearch" type="search" placeholder="Digite para filtrar"></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Jogador</th><th>E-mail</th><th>Status</th><th>Plano</th><th>Começou</th><th>Vence</th><th>Ações</th></tr></thead><tbody id="vipTableBody"><tr><td colspan="7"><div class="admin-empty">Carregando…</div></td></tr></tbody></table></div></section>`;
  }
  async function loadAdminPanel() {
    const message = document.getElementById('adminDataStatus');
    if (!adminAllowed || !window.FrostSensiFirebase?.isAdmin) {
      if (message) message.textContent = 'Esta área é exclusiva da conta administradora.';
      return;
    }
    if (message) message.textContent = 'Carregando contas e planos do Firestore…';
    try {
      const data = await window.FrostSensiFirebase.loadAdminData();
      adminUsers = data.users.sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || ''), 'pt-BR'));
      adminVips = data.vips;
      const select = document.getElementById('vipUser');
      if (select) {
        const previous = select.value;
        select.innerHTML = `<option value="">Selecione uma conta</option>${adminUsers.map(user => `<option value="${esc(user.uid)}">${esc(user.displayName || 'Jogador')} · ${esc(user.email || 'sem e-mail')}</option>`).join('')}`;
        if (adminUsers.some(user => user.uid === previous)) select.value = previous;
      }
      renderAdminStats();
      renderAdminRows();
      if (message) message.textContent = 'Lista atualizada. Contas novas aparecem depois do primeiro login Google.';
    } catch (error) {
      console.error('O painel VIP não conseguiu consultar o Firestore.', error);
      if (message) message.textContent = 'Não foi possível carregar os dados. Confira se o Cloud Firestore foi criado e se as regras firestore.rules foram publicadas.';
      const body = document.getElementById('vipTableBody');
      if (body) body.innerHTML = `<tr><td colspan="7"><div class="admin-empty">O painel precisa da conexão com o Firestore.</div></td></tr>`;
    }
  }
  async function saveVip(form) {
    if (!adminAllowed || !window.FrostSensiFirebase?.isAdmin) { toast('Acesso restrito ao administrador.', true); return; }
    const data = new FormData(form);
    const uid = String(data.get('uid') || '');
    const plan = String(data.get('plan') || '').trim();
    const startDate = String(data.get('startDate') || '');
    const endDate = calculateVipEndDate(plan, startDate);
    if (!uid || !VIP_PLANS[plan] || !startDate || !endDate) { toast('Preencha jogador, plano e data de início.', true); return; }
    try {
      await window.FrostSensiFirebase.setVip(uid, { plan, startDate, endDate });
      await loadAdminPanel();
      toast('VIP salvo com sucesso.');
    } catch (error) {
      console.error('Não foi possível salvar o VIP.', error);
      toast('Não foi possível salvar. Confira as regras do Firestore e tente novamente.', true);
    }
  }
  function editVip(uid) {
    const user = adminUsers.find(item => item.uid === uid);
    if (!user) return;
    const vip = adminVips.find(item => item.uid === uid);
    const select = document.getElementById('vipUser');
    if (select) select.value = uid;
    document.getElementById('vipPlan').value = vip?.plan || '';
    document.getElementById('vipStartDate').value = vip?.startDate || localDateValue();
    updateVipExpiryPreview();
    document.getElementById('vipForm')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('vipPlan')?.focus({ preventScroll: true });
  }
  function updateVipExpiryPreview() {
    const plan = document.getElementById('vipPlan')?.value || '';
    const startDate = document.getElementById('vipStartDate')?.value || '';
    const endDate = document.getElementById('vipEndDate');
    if (endDate) endDate.value = calculateVipEndDate(plan, startDate);
  }
  async function removeVip(uid) {
    if (!adminAllowed || !window.FrostSensiFirebase?.isAdmin) { toast('Acesso restrito ao administrador.', true); return; }
    const user = adminUsers.find(item => item.uid === uid);
    if (!window.confirm(`Remover o VIP de ${user?.displayName || user?.email || 'esta conta'}?`)) return;
    try {
      await window.FrostSensiFirebase.removeVip(uid);
      await loadAdminPanel();
      toast('VIP removido.');
    } catch (error) {
      console.error('Não foi possível remover o VIP.', error);
      toast('Não foi possível remover. Confira as regras do Firestore e tente novamente.', true);
    }
  }
  function applyTheme() {
    const theme = state.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#070b13' : '#f2f8fc');
  }

  function renderSettings() {
    const storageLabel = cloudReady ? 'Firestore + cópia local neste aparelho' : 'Cópia local · aguardando conexão com Firestore';
    return `${pageHeader('preferências e dados', 'Configurações', 'Seus dados são separados por conta Google e sincronizados no Firestore; o navegador mantém uma cópia para uso neste aparelho.')}
      <section class="card theme-card"><div class="card-head"><div><h2>Aparência do site</h2><p>Escolha o tema que prefere neste aparelho.</p></div><span class="pill">TEMA</span></div><div class="theme-options"><button class="btn theme-choice ${state.settings.theme === 'light' ? 'selected' : ''}" type="button" data-action="set-theme" data-theme-choice="light" aria-pressed="${state.settings.theme === 'light'}"><span aria-hidden="true">☀</span> Modo claro</button><button class="btn theme-choice ${state.settings.theme !== 'light' ? 'selected' : ''}" type="button" data-action="set-theme" data-theme-choice="dark" aria-pressed="${state.settings.theme !== 'light'}"><span aria-hidden="true">◐</span> Modo escuro</button></div></section>
      <div class="section-grid two-col"><section class="card" style="padding:17px"><div class="card-head"><div><h2>Dados da conta e cópias</h2><p>O conteúdo acompanha sua conta Google</p></div></div><div class="readout"><small>SINCRONIZAÇÃO</small><strong>${storageLabel}</strong></div><div class="device-readout"><div class="readout"><small>PERFIL</small><strong>${state.profile.name ? 'Configurado' : 'Ainda não configurado'}</strong></div><div class="readout"><small>CONFIGURAÇÕES</small><strong>${state.configs.length}</strong></div><div class="readout"><small>HISTÓRICO</small><strong>${state.history.length}</strong></div><div class="readout"><small>FOTO DE PERFIL</small><strong>${state.profile.avatar ? 'Sincronizada na conta' : googleProfile.photoURL ? 'Foto Google' : 'Nenhuma'}</strong></div></div><div class="divider"></div><input id="importFile" type="file" accept="application/json,.json" hidden><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" data-action="sync-now" ${!activeAccountUid || !cloudReady ? 'disabled' : ''}>Sincronizar agora</button><button class="btn" data-action="export">Baixar backup JSON</button><button class="btn" data-action="import">Restaurar backup JSON</button><button class="btn btn-danger" data-action="reset">Apagar dados desta conta</button></div><p class="micro" style="margin-top:12px">Perfil, aparelho, preferências, configurações e histórico são gravados em documentos separados por conta no Firestore. A cópia local permite continuar no mesmo navegador sem conexão; ela sincroniza quando o Firebase estiver disponível. O backup JSON continua sob seu controle e não é enviado automaticamente.</p></section>
      <section class="card" style="padding:17px"><div class="card-head"><div><h2>Usar no celular</h2><p>Instalação opcional como aplicativo web</p></div><span class="pill pill-green">PWA</span></div><div class="signal-list"><div class="signal-row"><span class="signal-dot"></span><div><strong>Instalar no Android</strong><small>Abra no Chrome. Quando disponível, use o botão abaixo; também pode instalar pelo menu do navegador.</small></div></div><div class="signal-row"><span class="signal-dot"></span><div><strong>Adicionar no iPhone</strong><small>Abra no Safari, toque em Compartilhar e escolha “Adicionar à Tela de Início”.</small></div></div><div class="signal-row"><span class="signal-dot"></span><div><strong>Abrir sem internet</strong><small>O app e a cópia local continuam neste aparelho. A nuvem sincroniza novamente quando a conexão voltar.</small></div></div></div><div class="divider"></div><button class="btn btn-primary" data-action="install-app">Instalar Frost Sensi</button><div class="notice-box" style="margin-top:12px"><span class="n-icon">${icon('info')}</span><div>O GitHub Pages entrega os arquivos públicos do app. A instalação adiciona o site à tela inicial; o manifesto descreve o nome, os ícones e a aparência do app.</div></div></section></div>`;
  }

  function renderInfoDialog(title, body, extra = '') {
    let dialog = document.getElementById('appDialog');
    if (!dialog) { dialog = document.createElement('dialog'); dialog.id = 'appDialog'; dialog.className = 'app-dialog'; document.body.appendChild(dialog); }
    dialog.innerHTML = `<form method="dialog" class="dialog-form"><div class="dialog-head"><div><div class="eyebrow">FROST SENSI</div><h2>${title}</h2></div><button class="icon-button" aria-label="Fechar">×</button></div>${body}${extra ? `<div class="dialog-actions">${extra}</div>` : ''}</form>`;
    dialog.showModal();
    return dialog;
  }
  function editConfig(id) {
    const c = state.configs.find(x => x.id === id);
    if (!c) return;
    const keys = [['general','Geral'],['red','Ponto vermelho'],['scope2','Mira 2x'],['scope4','Mira 4x'],['awm','AWM'],['look','Olhadinha'],['fire','Botão de disparo (%)']];
    const dialog = renderInfoDialog('Editar configuração', '<p class="micro">Edite os valores salvos. A mudança não altera o registro original no histórico.</p><div class="field"><label for="editConfigName">Nome</label><input id="editConfigName" maxlength="50" value="'+esc(c.name)+'"></div><div class="form-grid" style="margin-top:12px">'+keys.map(([k,l])=>`<div class="field"><label for="edit_${k}">${l}</label><input id="edit_${k}" type="number" min="0" max="${k==='fire'?100:200}" value="${esc(c.values?.[k] ?? 0)}"></div>`).join('')+'</div>', '<button class="btn btn-primary" type="button" data-action="commit-edit" data-id="'+esc(id)+'">Salvar alterações</button><button class="btn" value="cancel">Cancelar</button>');
    dialog.querySelector('[data-action="commit-edit"]').addEventListener('click', () => {
      const target = state.configs.find(x => x.id === id); if (!target) return;
      target.name = dialog.querySelector('#editConfigName').value.trim() || 'Configuração sem nome';
      for (const [key] of keys) { target.values[key] = clamp(numberOrNull(dialog.querySelector(`#edit_${key}`).value) ?? 0, 0, key === 'fire' ? 100 : 200); }
      persist(); dialog.close(); render(); toast('Configuração atualizada.');
    });
  }
  function saveCurrent() {
    const r = state.currentResult;
    if (!r) { toast('Gere uma recomendação primeiro.', true); return; }
    if (state.configs.some(c => c.sourceResultId === r.id)) { toast('Esta recomendação já está salva.'); return; }
    const c = { ...JSON.parse(JSON.stringify(r)), id: makeId(), sourceResultId: r.id, name: 'Configuração Frost', favorite: false };
    state.configs.unshift(c); persist(); render(); toast('Configuração salva na sua biblioteca.');
  }
  function deleteConfig(id) {
    const c = state.configs.find(x => x.id === id); if (!c) return;
    if (!window.confirm(`Excluir “${c.name}” da sua biblioteca? O registro no histórico será mantido.`)) return;
    recordPendingDelete('configs', id); state.configs = state.configs.filter(x => x.id !== id); persist(); render(); toast('Configuração removida.');
  }
  function deleteHistory(id) {
    const h = state.history.find(x => x.id === id); if (!h) return;
    if (!window.confirm('Excluir este registro do histórico?')) return;
    recordPendingDelete('history', id); state.history = state.history.filter(x => x.id !== id);
    if (state.currentResult?.id === id) state.currentResult = null;
    persist(); render(); toast('Registro excluído.');
  }
  function onGenerate(form) {
    const formData = new FormData(form);
    const selectedSymptoms = formData.getAll('symptoms');
    if (selectedSymptoms.includes('boa') && selectedSymptoms.length > 1) {
      toast('“Está funcionando bem” não combina com outro sintoma. Revise sua seleção.', true); return;
    }
    if (selectedSymptoms.includes('boa')) form.querySelectorAll('input[name="symptoms"]').forEach(input => { if (input.value !== 'boa') input.checked = false; });
    const quota = monthlyGenerationQuota();
    if (quota.used >= quota.limit) {
      toast(quota.isVip ? 'Você usou as 25 recomendações VIP deste mês. O limite renova no próximo mês.' : 'Você usou as 5 recomendações grátis deste mês. O limite renova no próximo mês; veja os planos VIP para ter 25.', true);
      return;
    }
    state.monthlyUsage = { period: quota.period, generations: quota.used + 1 };
    const result = calcRecommendation(form);
    state.currentResult = result;
    state.history.unshift(JSON.parse(JSON.stringify(result)));
    persist(); render(); toast('Recomendação gerada. Teste no treinamento antes de aplicar.');
  }
  function setFeedback(value) {
    const r = state.currentResult;
    if (!r) return;
    r.feedback = value;
    const row = state.history.find(h => h.id === r.id);
    if (row) row.feedback = value;
    persist(); render(); toast('Avaliação registrada no seu histórico.');
  }
  function useConfig(id) {
    const c = state.configs.find(x => x.id === id); if (!c) return;
    state.currentResult = { ...JSON.parse(JSON.stringify(c)), id: makeId(), createdAt: new Date().toISOString(), name: c.name, feedback: null };
    persist(); go('gerador'); toast('Valores carregados para revisão.');
  }
  async function installApp() {
    if (!deferredInstallPrompt) {
      renderInfoDialog('Adicionar à tela inicial', '<p>Este navegador não abriu a instalação automática. No iPhone, abra o site no Safari, toque em <strong>Compartilhar</strong> e escolha <strong>Adicionar à Tela de Início</strong>. No Android, abra o menu do Chrome e escolha <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</p>');
      return;
    }
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (choice?.outcome === 'accepted') toast('Instalação do Frost Sensi iniciada.');
    else toast('Instalação cancelada. Você pode tentar novamente pelo menu do navegador.');
  }

  document.addEventListener('click', event => {
    const page = event.target.closest('[data-page]');
    if (page) { go(page.dataset.page); return; }
    const nav = event.target.closest('[data-go]');
    if (nav) { go(nav.dataset.go); return; }
    const feedback = event.target.closest('[data-feedback]');
    if (feedback) { setFeedback(feedback.dataset.feedback); return; }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    const { action: kind, id } = action.dataset;
    if (kind === 'save-current') saveCurrent();
    else if (kind === 'favorite') { const c = state.configs.find(x => x.id === id); if (c) { c.favorite = !c.favorite; persist(); render(); toast(c.favorite ? 'Adicionada às favoritas.' : 'Removida das favoritas.'); } }
    else if (kind === 'delete-config') deleteConfig(id);
    else if (kind === 'delete-history') deleteHistory(id);
    else if (kind === 'edit-config') editConfig(id);
    else if (kind === 'rename-config') { const c = state.configs.find(x => x.id === id); if (c) { const name = window.prompt('Novo nome para a configuração:', c.name); if (name !== null && name.trim()) { c.name = name.trim().slice(0,50); persist(); render(); toast('Nome atualizado.'); } } }
    else if (kind === 'use-config') useConfig(id);
    else if (kind === 'clear-generator') { state.currentResult = null; persist(); render(); }
    else if (kind === 'refine') { toast('Altere um sintoma ou um valor atual no formulário e gere outra recomendação.'); document.getElementById('generatorForm')?.scrollIntoView({behavior:'smooth',block:'start'}); }
    else if (kind === 'export') exportData();
    else if (kind === 'import') document.getElementById('importFile')?.click();
    else if (kind === 'install-app') installApp();
    else if (kind === 'set-theme') { state.settings.theme = action.dataset.themeChoice === 'light' ? 'light' : 'dark'; applyTheme(); persist(); render(); toast(state.settings.theme === 'light' ? 'Modo claro ativado.' : 'Modo escuro ativado.'); }
    else if (kind === 'refresh-admin') loadAdminPanel();
    else if (kind === 'edit-vip') editVip(id);
    else if (kind === 'remove-vip') removeVip(id);
    else if (kind === 'clear-vip-form') { const form = document.getElementById('vipForm'); form?.reset(); if (document.getElementById('vipStartDate')) document.getElementById('vipStartDate').value = localDateValue(); updateVipExpiryPreview(); }
    else if (kind === 'reset') resetData();
    else if (kind === 'sync-now') flushCloudSave().then(saved => { if (saved) toast('Dados sincronizados com sua conta.'); }).catch(() => toast('A cópia local foi mantida; a sincronização será tentada novamente.', true));
  });

  document.addEventListener('submit', event => {
    if (event.target.id === 'profileForm') {
      event.preventDefault(); const fd = new FormData(event.target);
      state.profile.name = String(fd.get('name') || '').trim(); state.profile.nickname = String(fd.get('nickname') || '').trim().replace(/^@/, '');
      state.profile.style = String(fd.get('style') || 'equilibrado'); state.profile.preferences = String(fd.get('preferences') || '').trim();
      persist(); render(); toast('Perfil salvo na sua conta e neste aparelho.');
    }
    if (event.target.id === 'deviceForm') {
      event.preventDefault(); const fd = new FormData(event.target);
      state.device = { brand: String(fd.get('brand')||'').trim(), model:String(fd.get('model')||'').trim(), ram:String(fd.get('ram')||'').trim(), processor:String(fd.get('processor')||'').trim(), dpi:String(fd.get('dpi')||'').trim(), refresh:String(fd.get('refresh')||'').trim(), os:String(fd.get('os')||'').trim() };
      persist(); render(); toast('Dados do aparelho salvos na sua conta.');
    }
    if (event.target.id === 'generatorForm') { event.preventDefault(); onGenerate(event.target); }
    if (event.target.id === 'vipForm') { event.preventDefault(); saveVip(event.target); }
  });

  document.addEventListener('change', event => {
    if (event.target.id === 'compareA' || event.target.id === 'compareB') updateCompare();
    if (event.target.id === 'vipPlan' || event.target.id === 'vipStartDate') updateVipExpiryPreview();
    if (event.target.id === 'avatarFile') {
      const file = event.target.files?.[0]; if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { toast('Escolha uma imagem PNG, JPG ou WebP.', true); event.target.value=''; return; }
      if (file.size > 1024 * 1024) { toast('A imagem deve ter até 1 MB.', true); event.target.value=''; return; }
      const reader = new FileReader(); reader.onload = async () => { try { state.profile.avatar = await compressAvatar(String(reader.result || '')); if (persist()) { render(); toast('Foto de perfil atualizada e pronta para sincronizar.'); } } catch { toast('Não foi possível preparar essa imagem. Tente outra foto.', true); } }; reader.readAsDataURL(file);
    }
    if (event.target.id === 'importFile') importDataFile(event.target.files?.[0]);
  });

  document.addEventListener('input', event => {
    if (event.target.id === 'vipSearch') renderAdminRows();
  });

  function exportData() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), app: 'Frost Sensi', data: state }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `frost-sensi-dados-${new Date().toISOString().slice(0,10)}.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); toast('Arquivo JSON baixado.');
  }
  function importDataFile(file) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast('O backup precisa ter menos de 10 MB.', true); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const payload = JSON.parse(String(reader.result || '{}'));
        const data = payload?.data;
        if (payload.app !== 'Frost Sensi' || !data || !data.profile || !Array.isArray(data.configs) || !Array.isArray(data.history)) throw new Error('Formato inválido');
        const defaults = blankState();
        const currentMonthlyUsage = state.monthlyUsage || defaults.monthlyUsage;
        const profile = { ...defaults.profile, ...data.profile };
        if (!['equilibrado', 'rush', 'precisao'].includes(profile.style)) profile.style = 'equilibrado';
        if (typeof profile.avatar !== 'string' || profile.avatar.length > 1400000 || (profile.avatar && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(profile.avatar))) profile.avatar = '';
        if (profile.avatar.length > 350000) profile.avatar = await compressAvatar(profile.avatar);
        const importedConfigs = data.configs.filter(item => item && typeof item === 'object').slice(0, 200);
        const importedHistory = data.history.filter(item => item && typeof item === 'object').slice(0, 1000);
        const importedConfigIds = new Set(importedConfigs.map(item => String(item.id || '')));
        const importedHistoryIds = new Set(importedHistory.map(item => String(item.id || '')));
        state.configs.filter(item => !importedConfigIds.has(String(item.id || ''))).forEach(item => recordPendingDelete('configs', item.id));
        state.history.filter(item => !importedHistoryIds.has(String(item.id || ''))).forEach(item => recordPendingDelete('history', item.id));
        state = {
          ...defaults, ...data,
          profile: { ...profile, id: typeof profile.id === 'string' ? profile.id : defaults.profile.id },
          device: { ...defaults.device, ...(data.device || {}) },
          monthlyUsage: currentMonthlyUsage,
          configs: importedConfigs,
          history: importedHistory,
          settings: { ...defaults.settings, ...(data.settings || {}) },
          currentResult: data.currentResult && typeof data.currentResult === 'object' ? data.currentResult : null
        };
        applyTheme();
        compareIds = [];
        if (persist()) { go('inicio'); toast('Backup restaurado neste dispositivo.'); }
      } catch {
        toast('Este arquivo não parece ser um backup Frost Sensi válido.', true);
      }
    };
    reader.readAsText(file);
  }
  function resetData() {
    if (!window.confirm('Apagar perfil, aparelho, configurações e histórico desta conta? Esta ação não pode ser desfeita.')) return;
    const monthlyUsage = state.monthlyUsage;
    recordClearAll(); state = blankState(); state.monthlyUsage = monthlyUsage; compareIds = []; applyTheme(); persist(); go('inicio'); toast('Dados desta conta apagados.');
  }

  menuToggle.addEventListener('click', () => {
    if (sidebar.classList.contains('open')) closeMobileMenu();
    else {
      sidebar.classList.add('open');
      syncMobileMenu();
      sidebar.querySelector('.nav-link[data-page]')?.focus();
    }
  });
  mobileScrim.addEventListener('click', () => closeMobileMenu());
  document.addEventListener('keydown', event => {
    if (!mobileMenuQuery.matches || !sidebar.classList.contains('open')) return;
    if (event.key === 'Escape') { event.preventDefault(); closeMobileMenu(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...sidebar.querySelectorAll('a[href], button:not([disabled])')].filter(el => el.getClientRects().length);
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  const handleMenuViewportChange = () => syncMobileMenu();
  if (mobileMenuQuery.addEventListener) mobileMenuQuery.addEventListener('change', handleMenuViewportChange);
  else mobileMenuQuery.addListener(handleMenuViewportChange);
  document.getElementById('noticeClose').addEventListener('click', () => document.querySelector('.local-notice')?.remove());
  window.addEventListener('frostsensi:google-profile', event => {
    const detail = event.detail;
    googleProfile = {
      uid: typeof detail?.uid === 'string' ? detail.uid : '',
      displayName: typeof detail?.displayName === 'string' ? detail.displayName.trim() : '',
      photoURL: typeof detail?.photoURL === 'string' ? detail.photoURL : '',
      vip: detail?.vip && typeof detail.vip === 'object' ? detail.vip : null
    };
    adminAllowed = Boolean(detail?.isAdmin);
    document.getElementById('adminNav').hidden = !adminAllowed;
    if (!adminAllowed && currentPage === 'admin') currentPage = 'inicio';
    switchAccount(detail).then(() => { updateIdentity(); render(); }).catch(error => {
      console.error('Não foi possível carregar os dados desta conta.', error);
      updateCloudSyncStatus('Não foi possível abrir a cópia desta conta', 'error');
      render();
    });
  });
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    toast('Frost Sensi instalado neste aparelho.');
  });
  document.getElementById('today').textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date()).toUpperCase();
  applyTheme();
  syncMobileMenu();
  updateIdentity(); render();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  }
})();
