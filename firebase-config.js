// Preencha este objeto com a configuração pública do app Web no Firebase Console.
// Não use chave privada nem JSON de service account neste arquivo.
export const firebaseConfig = {
  apiKey: 'AIzaSyD8LrPzlANMgWwU4Mw0bbOMqwAkIv_NQcI',
  authDomain: 'frostsensi-c679f.firebaseapp.com',
  projectId: 'frostsensi-c679f',
  appId: '1:104311795825:web:4592bec78df1aabff8abd0'
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);
