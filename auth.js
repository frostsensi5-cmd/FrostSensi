import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';

const authGate = document.getElementById('authGate');
const appShell = document.getElementById('appShell');
const signInButton = document.getElementById('googleSignIn');
const status = document.getElementById('authStatus');
const identity = document.getElementById('authUserLabel');
const signOutButton = document.getElementById('signOut');
const adminNav = document.getElementById('adminNav');
let sessionPlayerData = null;
let sessionCloudReady = false;
let sessionVip = null;

function setMode(mode) {
  document.body.classList.remove('auth-pending', 'auth-required', 'auth-ready');
  document.body.classList.add(mode);
  const authenticated = mode === 'auth-ready';
  appShell.toggleAttribute('inert', !authenticated);
  appShell.setAttribute('aria-hidden', String(!authenticated));
  authGate.setAttribute('aria-hidden', String(authenticated));
  signOutButton.hidden = !authenticated;
}

function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('is-error', isError);
}

function publishGoogleProfile(user, isAdmin = false, vip = null, playerData = sessionPlayerData, cloudReady = sessionCloudReady) {
  if (!user) {
    sessionPlayerData = null;
    sessionCloudReady = false;
    sessionVip = null;
  } else {
    sessionPlayerData = playerData;
    sessionCloudReady = Boolean(cloudReady);
    sessionVip = vip;
  }
  window.dispatchEvent(new CustomEvent('frostsensi:google-profile', {
    detail: user ? { uid: user.uid, displayName: user.displayName || '', photoURL: user.photoURL || '', isAdmin, vip, playerData: sessionPlayerData, cloudReady: sessionCloudReady } : null
  }));
}

function explainAuthError(error) {
  const messages = {
    'auth/unauthorized-domain': 'Este endereço ainda não foi autorizado nas configurações do Firebase Authentication.',
    'auth/operation-not-allowed': 'Ative o provedor Google no Firebase Authentication.',
    'auth/network-request-failed': 'Não foi possível conectar. Confira sua internet e tente novamente.',
    'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.',
    'auth/popup-closed-by-user': 'A janela de login foi fechada antes de concluir. Tente novamente quando quiser.'
  };
  return messages[error?.code] || 'Não foi possível concluir a entrada com Google. Tente novamente.';
}

if (!isFirebaseConfigured) {
  setMode('auth-required');
  signInButton.disabled = true;
  showStatus('O Firebase ainda não foi conectado. O site exige login; preencha a configuração Web em firebase-config.js para liberar a entrada.', true);
} else {
  try {
    showStatus('Conectando ao Firebase Authentication…');
    const [appSdk, authSdk, firestoreSdk] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js')
    ]);
    const firebaseApp = appSdk.initializeApp(firebaseConfig);
    const auth = authSdk.getAuth(firebaseApp);
    const db = firestoreSdk.getFirestore(firebaseApp);
    const googleProvider = new authSdk.GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });

    await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);

    signInButton.disabled = false;
    showStatus('Entre com sua conta Google para continuar.');
    setMode('auth-required');

    function makeAdminApi(user, isAdmin) {
      let cachedRoot = null;
      let cachedConfigs = new Map();
      let cachedHistory = new Map();
      const playerRef = firestoreSdk.doc(db, 'players', user.uid);
      const docId = value => {
        let id = encodeURIComponent(String(value || 'record'));
        if (id === '.' || id === '..' || /^__.*__$/.test(id)) id = `record_${id}`;
        return id.slice(0, 1400);
      };
      async function loadPlayerData() {
        const [rootSnapshot, configsSnapshot, historySnapshot] = await Promise.all([
          firestoreSdk.getDoc(playerRef),
          firestoreSdk.getDocs(firestoreSdk.collection(playerRef, 'configs')),
          firestoreSdk.getDocs(firestoreSdk.collection(playerRef, 'history'))
        ]);
        const root = rootSnapshot.exists() ? rootSnapshot.data() : {};
        const configs = configsSnapshot.docs.map(item => ({ ...item.data(), id: item.data().id || item.id }));
        const history = historySnapshot.docs.map(item => ({ ...item.data(), id: item.data().id || item.id }));
        cachedRoot = { uid: user.uid, schemaVersion: 1, profile: root.profile || {}, device: root.device || {}, settings: root.settings || {}, currentResult: root.currentResult || null, monthlyUsage: root.monthlyUsage || null };
        cachedConfigs = new Map(configsSnapshot.docs.map(item => [item.id, item.data()]));
        cachedHistory = new Map(historySnapshot.docs.map(item => [item.id, item.data()]));
        if (!rootSnapshot.exists() && !configs.length && !history.length) return null;
        return { ...root, configs, history };
      }
      async function savePlayerData(data) {
        const now = new Date();
        const currentPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const root = {
          uid: user.uid,
          schemaVersion: 1,
          profile: data.profile || {},
          device: data.device || {},
          settings: data.settings || {},
          currentResult: data.currentResult || null,
          monthlyUsage: data.monthlyUsage || { period: currentPeriod, generations: 0 }
        };
        if (new TextEncoder().encode(JSON.stringify(root)).byteLength > 850000) throw new Error('PLAYER_DATA_TOO_LARGE');
        const operations = [];
        if (JSON.stringify(root) !== JSON.stringify(cachedRoot)) {
          operations.push({ kind: 'set', ref: playerRef, data: { ...root, updatedAt: firestoreSdk.serverTimestamp() }, options: { merge: true } });
        }
        const diffCollection = (collectionName, records, previous) => {
          const desired = new Map();
          (Array.isArray(records) ? records : []).forEach((record, index) => {
            if (!record || typeof record !== 'object') return;
            const id = docId(record.id || `record-${index + 1}`);
            desired.set(id, { ...record, id: record.id || id });
          });
          for (const [id] of previous) {
            if (!desired.has(id)) operations.push({ kind: 'delete', ref: firestoreSdk.doc(playerRef, collectionName, id) });
          }
          for (const [id, record] of desired) {
            if (JSON.stringify(previous.get(id)) !== JSON.stringify(record)) {
              operations.push({ kind: 'set', ref: firestoreSdk.doc(playerRef, collectionName, id), data: record });
            }
          }
          return desired;
        };
        const desiredConfigs = diffCollection('configs', data.configs, cachedConfigs);
        const desiredHistory = diffCollection('history', data.history, cachedHistory);
        for (let offset = 0; offset < operations.length; offset += 400) {
          const batch = firestoreSdk.writeBatch(db);
          operations.slice(offset, offset + 400).forEach(operation => {
            if (operation.kind === 'delete') batch.delete(operation.ref);
            else if (operation.options) batch.set(operation.ref, operation.data, operation.options);
            else batch.set(operation.ref, operation.data);
          });
          await batch.commit();
        }
        cachedRoot = root;
        cachedConfigs = desiredConfigs;
        cachedHistory = desiredHistory;
      }

      const api = {
        uid: user.uid,
        isAdmin,
        loadPlayerData,
        savePlayerData,
        async loadOwnVip() {
          const snapshot = await firestoreSdk.getDoc(firestoreSdk.doc(db, 'vipEntitlements', user.uid));
          return snapshot.exists() ? { uid: user.uid, ...snapshot.data() } : null;
        }
      };
      if (!isAdmin) return api;
      return {
        ...api,
        async loadAdminData() {
          const [usersSnapshot, vipSnapshot] = await Promise.all([
            firestoreSdk.getDocs(firestoreSdk.collection(db, 'userDirectory')),
            firestoreSdk.getDocs(firestoreSdk.collection(db, 'vipEntitlements'))
          ]);
          return {
            users: usersSnapshot.docs.map(item => ({ uid: item.id, ...item.data() })),
            vips: vipSnapshot.docs.map(item => ({ uid: item.id, ...item.data() }))
          };
        },
        async setVip(userUid, entitlement) {
          await firestoreSdk.setDoc(firestoreSdk.doc(db, 'vipEntitlements', userUid), {
            uid: userUid,
            plan: entitlement.plan.trim(),
            startDate: entitlement.startDate,
            endDate: entitlement.endDate || '',
            updatedAt: firestoreSdk.serverTimestamp(),
            updatedBy: user.uid
          });
          if (userUid === user.uid) publishGoogleProfile(user, isAdmin, { uid: userUid, ...entitlement });
        },
        async removeVip(userUid) {
          await firestoreSdk.deleteDoc(firestoreSdk.doc(db, 'vipEntitlements', userUid));
          if (userUid === user.uid) publishGoogleProfile(user, isAdmin, null);
        }
      };
    }

    authSdk.onAuthStateChanged(auth, async user => {
      if (!user) {
        identity.textContent = '';
        window.FrostSensiFirebase = null;
        adminNav.hidden = true;
        publishGoogleProfile(null);
        signInButton.disabled = false;
        showStatus('Entre com sua conta Google para continuar.');
        setMode('auth-required');
        return;
      }

      const usedGoogle = user.providerData.some(provider => provider.providerId === 'google.com');
      if (!usedGoogle) {
        authSdk.signOut(auth).catch(() => {});
        window.FrostSensiFirebase = null;
        adminNav.hidden = true;
        publishGoogleProfile(null);
        showStatus('Este site aceita somente contas Google.', true);
        setMode('auth-required');
        return;
      }

      const isAdmin = String(user.email || '').trim().toLowerCase() === 'frostsensi5@gmail.com' && user.emailVerified;
      window.FrostSensiFirebase = makeAdminApi(user, isAdmin);
      adminNav.hidden = !isAdmin;
      identity.textContent = user.displayName || 'Conta Google';
      let playerData = null;
      let cloudReady = false;
      let vip = null;
      try {
        playerData = await window.FrostSensiFirebase.loadPlayerData();
        cloudReady = true;
      } catch (error) {
        console.warn('Não foi possível carregar os dados da conta no Firestore.', error);
      }
      try {
        vip = await window.FrostSensiFirebase.loadOwnVip();
      } catch (error) {
        console.warn('Não foi possível consultar o plano VIP da conta.', error);
      }
      if (auth.currentUser?.uid !== user.uid) return;
      publishGoogleProfile(user, isAdmin, vip, playerData, cloudReady);
      showStatus(cloudReady ? 'Acesso liberado.' : 'Acesso liberado com a cópia local; os dados da nuvem ainda não responderam.', !cloudReady);
      setMode('auth-ready');

      if (user.email && user.emailVerified) {
        try {
          await firestoreSdk.setDoc(firestoreSdk.doc(db, 'userDirectory', user.uid), {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName || '',
            updatedAt: firestoreSdk.serverTimestamp()
          }, { merge: true });
        } catch (error) {
          console.warn('Perfil não foi registrado no diretório do Frost Sensi.', error);
        }
      }
    }, error => {
      setMode('auth-required');
      showStatus(explainAuthError(error), true);
    });

    window.addEventListener('online', async () => {
      const user = auth.currentUser;
      if (!user || !window.FrostSensiFirebase) return;
      const isAdmin = String(user.email || '').trim().toLowerCase() === 'frostsensi5@gmail.com' && user.emailVerified;
      let playerData = null;
      let vip = sessionVip;
      let cloudReady = false;
      try {
        playerData = await window.FrostSensiFirebase.loadPlayerData();
        cloudReady = true;
      } catch (error) {
        console.warn('A reconexão dos dados da conta ainda não foi concluída.', error);
      }
      try { vip = await window.FrostSensiFirebase.loadOwnVip(); }
      catch (error) { console.warn('A reconexão do plano VIP ainda não foi concluída.', error); }
      if (auth.currentUser?.uid === user.uid && cloudReady) publishGoogleProfile(user, isAdmin, vip, playerData, true);
      try {
        if (user.email && user.emailVerified) {
          await firestoreSdk.setDoc(firestoreSdk.doc(db, 'userDirectory', user.uid), {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName || '',
            updatedAt: firestoreSdk.serverTimestamp()
          }, { merge: true });
        }
      } catch (error) { console.warn('A reconexão do diretório de contas ainda não foi concluída.', error); }
    });

    signInButton.addEventListener('click', async () => {
      signInButton.disabled = true;
      showStatus('Abrindo a janela segura do Google…');
      try {
        await authSdk.signInWithPopup(auth, googleProvider);
      } catch (error) {
        signInButton.disabled = false;
        showStatus(explainAuthError(error), true);
      }
    });

    signOutButton.addEventListener('click', async () => {
      signOutButton.disabled = true;
      try {
        if (window.FrostSensiPrepareSignOut && sessionCloudReady) {
          let syncTimeout;
          try {
            await Promise.race([
              window.FrostSensiPrepareSignOut(),
              new Promise((_, reject) => { syncTimeout = window.setTimeout(() => reject(new Error('SYNC_TIMEOUT')), 12000); })
            ]);
          }
          catch {
            const proceed = window.confirm('A sincronização ainda não terminou. Sua cópia local está salva. Quer sair mesmo assim?');
            if (!proceed) return;
            window.FrostSensiResetSyncQueue?.();
          } finally {
            if (syncTimeout) window.clearTimeout(syncTimeout);
          }
        }
        await authSdk.signOut(auth);
      } catch (error) {
        showStatus(explainAuthError(error), true);
      } finally {
        signOutButton.disabled = false;
      }
    });
  } catch (error) {
    console.error('Firebase Authentication could not start.', error);
    setMode('auth-required');
    signInButton.disabled = true;
    showStatus('Não foi possível iniciar o Firebase. Confira a configuração e sua conexão com a internet.', true);
  }
}
