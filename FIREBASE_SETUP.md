# Frost Sensi — conectar e configurar o Firebase

## O que é salvo

- O login usa somente Google Authentication.
- `userDirectory/{uid}` guarda UID, e-mail, nome Google e data de atualização para o painel localizar contas.
- `vipEntitlements/{uid}` guarda plano, início, vencimento, data de atualização e UID do administrador.
- `players/{uid}` guarda perfil, aparelho, preferências, tema atual, contador mensal de recomendações e recomendação atual. As subcoleções `players/{uid}/configs` e `players/{uid}/history` guardam a biblioteca e o histórico.
- Cada jogador só lê e grava os próprios dados. O administrador não recebe acesso aos dados de jogo.
- Uma cópia por conta no `localStorage` mantém a interface utilizável no mesmo aparelho. Alterações sincronizam quando o Firestore está disponível; o botão **Sincronizar agora** e o logout aguardam a gravação. Se a conexão cair, as alterações pendentes ficam na cópia local e são retomadas quando a conexão voltar.
- O contador mensal permite gerar até 5 recomendações no plano grátis e 25 enquanto o VIP estiver ativo. A contagem não depende do histórico, então excluir registros não libera novas gerações.
- Um avatar escolhido pelo jogador é reduzido para WebP antes de ser gravado no documento de perfil. A foto do Google é exibida pela URL do provedor. Não é necessário ativar Firebase Storage nem Cloud Functions.

## Configuração no Firebase Console

1. O arquivo `firebase-config.js` já contém a configuração pública do app Web Frost Sensi. Confira no Console se ela corresponde ao projeto que você quer usar.
2. Em **Authentication → Sign-in method**, ative o provedor **Google**.
3. Em **Authentication → Settings → Authorized domains**, autorize o domínio final do GitHub Pages. Para um site de projeto, inclua o domínio `usuario.github.io`.
4. Crie o banco **Cloud Firestore**.
5. Publique as regras de `firestore.rules` com Firebase CLI ou copie o conteúdo para **Firestore → Rules** no Console.
6. Publique o site por HTTPS. Faça login para confirmar a gravação do diretório, dos dados pessoais e do VIP.

A configuração Web é pública e serve para identificar o app. Não coloque no frontend uma chave de service account, chave privada ou segredo de servidor.

## Acesso ao painel VIP

O menu **Administração VIP** aparece para a conta verificada `frostsensi5@gmail.com`. O painel permite conceder, editar e remover VIP e lista nome, e-mail, status, plano, início e vencimento. Os únicos planos são mensal (R$ 35,00) e anual (R$ 300,00); o vencimento é calculado pela duração a partir da data de início. A conta escolhida precisa ter feito login ao menos uma vez para aparecer no diretório.

As regras também verificam a autorização no Firestore: só o administrador verificado pode listar contas, listar VIPs e alterar concessões. Cada jogador só pode ler o próprio VIP. O código não precisa de Storage nem Cloud Functions.

## Publicar as regras

Com Firebase CLI instalado e autenticado, a partir desta pasta:

```sh
firebase use SEU_PROJECT_ID
firebase deploy --only firestore:rules
```

O `firebase.json` já aponta para `firestore.rules`. Confira o projeto ativo antes de publicar.

## Uso e limites

- O app estático pode ficar no GitHub Pages; Auth e Firestore são serviços Firebase.
- A primeira migração tenta associar os dados antigos do navegador à primeira conta Google que entrar naquele aparelho. Depois, cada conta usa sua própria cópia local.
- Se o app abrir sem conexão, ele conserva alterações no aparelho. Ao voltar a ficar online, ele tenta reconciliar as alterações pendentes e sincronizar.
- Para a foto manual, o app comprime a imagem e mantém o perfil abaixo do limite de documento do Firestore. Configurações e histórico ficam em documentos separados para evitar acumular tudo em um só documento.
- O painel e os dados em nuvem só funcionam depois de habilitar Google Auth, criar Firestore e publicar as regras.
- As conversas de pagamento abrem no WhatsApp; a confirmação e a concessão VIP continuam manuais.
