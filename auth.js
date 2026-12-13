import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';

const authGate = document.getElementById('authGate');
const appShell = document.getElementById('appShell');
const signInButton = document.getElementById('googleSignIn');
const status = document.getElementById('authStatus');
const identity = document.getElementById('authUserLabel');
const signOutButton = document.getElementById('signOut');
const adminNav = document.getElementById('adminNav');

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

function publishGoogleProfile(user, isAdmin = false, vip = null) {
  window.dispatchEvent(new CustomEvent('frostsensi:google-profile', {
    detail: user ? { displayName: user.displayName || '', photoURL: user.photoURL || '', isAdmin, vip } : null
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
      const api = {
        isAdmin,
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
      publishGoogleProfile(user, isAdmin);
      window.FrostSensiFirebase.loadOwnVip().then(vip => {
        if (auth.currentUser?.uid === user.uid) publishGoogleProfile(user, isAdmin, vip);
      }).catch(error => {
        console.warn('Não foi possível consultar o plano VIP da conta.', error);
      });
      showStatus('Acesso liberado.');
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
