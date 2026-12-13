# Frost Sensi — preparação do Firebase

## Decisões recebidas

- Login somente com Google.
- E-mail único do administrador: `frostsensi5@gmail.com`.
- O painel administrativo poderá ver apenas métricas gerais, sem abrir perfis individuais.
- Dados pessoais e configurações devem sincronizar pelo Firebase.
- A interface pode ser hospedada no GitHub Pages; o frontend continua estático.
- A tela de login Google e o bloqueio de entrada já estão no app. O acesso usa janela pop-up do Google, opção adequada para hospedagem externa como GitHub Pages. Ainda não existe projeto Firebase, então não há `firebaseConfig`, provedor Google ativo, banco ou domínio autorizado; sem isso, o botão fica desativado e o app permanece bloqueado.

## O que falta criar no Firebase Console

1. Criar um projeto Firebase para o Frost Sensi e registrar um app Web.
2. Em **Authentication → Sign-in method**, ativar apenas o provedor **Google**.
3. Em **Authentication → Settings → Authorized domains**, adicionar o domínio do GitHub Pages depois de definir o endereço de publicação.
4. Criar um banco **Cloud Firestore**.
5. Ativar **Cloud Storage** caso os avatares enviados pelos jogadores também devam sincronizar.
6. Implantar a Cloud Function agregadora. Métricas iniciais propostas: total de contas, pessoas ativas nos últimos 30 dias e totais de sensibilidades/histórico; somente os valores agregados podem ser lidos pelo administrador.
7. Publicar `firestore.rules` e `storage.rules`, que limitam cada jogador ao próprio UID e dão à conta administradora leitura apenas do documento agregado.

## Configuração necessária para conectar o site

No registro do app Web, copiar somente a configuração pública mostrada pelo Firebase: `apiKey`, `authDomain`, `projectId`, `appId` e, quando existir, `storageBucket`/`messagingSenderId`. Esses valores identificam o app Web e não são uma chave de service account. Nunca compartilhar chave privada, JSON de service account ou segredo de servidor.

Depois de criar o projeto, informar também o endereço previsto do GitHub Pages (por exemplo, `usuario.github.io` ou `usuario.github.io/repositorio`) para que o domínio seja autorizado e os caminhos relativos sejam conferidos.

## Modelo de dados proposto

- Firestore: documento por UID, sem e-mail como identificador (`players/{uid}`), com perfil, aparelho, preferências, sensibilidades e histórico.
- Storage: avatar de cada pessoa em caminho isolado por UID, se o avatar for incluído na sincronização.
- Google Auth: usuário autenticado pelo Firebase; a UI de administrador compara o e-mail confirmado `frostsensi5@gmail.com`.
- Regras do Firestore e Storage devem reforçar essa separação no servidor. Esconder um botão na interface não protege dados.

O conteúdo que o jogador preencher será enviado ao Firebase quando o app estiver conectado; o requisito anterior de manter tudo exclusivamente no aparelho fica substituído pela decisão mais recente. O cache PWA ainda poderá manter os arquivos da interface disponíveis offline; a sincronização dos dados dependerá de conexão e da política offline do Firebase.

## Acesso administrativo confirmado

O administrador terá acesso somente a métricas gerais, sem leitura, edição ou exclusão de dados individuais. Para manter os totais confiáveis, use uma Cloud Function para atualizar o resumo agregado quando contas, sensibilidades ou histórico forem alterados. Não permita que clientes publiquem os próprios totais; isso permitiria falsificar o painel.

## Estado da implementação

- O manifesto de instalação PWA está em `manifest.json` e o service worker armazena a interface estática.
- `firebase.json`, `firestore.rules` e `storage.rules` estão preparados como base; ainda precisam ser revisados junto com o esquema final e publicados no projeto.
- A tela exige login Google e o conteúdo não aparece sem sessão. A autenticação só poderá funcionar após preencher `firebase-config.js`, ativar Google Auth e autorizar o domínio.
- A versão atual ainda mantém os dados localmente; Firestore, sincronização e painel de métricas dependem do projeto, regras e função agregadora.
- Não colocar valores de configuração inventados no código nem tentar tratar Firebase como pronto antes de habilitar Auth, Firestore e os domínios autorizados.
