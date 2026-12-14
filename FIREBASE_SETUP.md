# Frost Sensi — conectar e configurar o Firebase

## O que o app envia ao Firebase

- O login usa apenas Google Authentication.
- `userDirectory/{uid}` guarda UID, e-mail, nome Google e data de atualização. O painel administrativo usa esse diretório para localizar contas.
- `vipEntitlements/{uid}` guarda plano, início, vencimento, data de atualização e UID do administrador que fez a alteração.
- Perfil de jogo, dados do aparelho, sensibilidades, configurações, avatar enviado manualmente e histórico continuam apenas no navegador. A foto do Google é exibida pela URL fornecida pelo provedor e não é carregada no Storage.
- Não há Cloud Storage nem Cloud Functions nessa versão. A lista e as métricas do painel VIP são calculadas a partir das duas coleções acima e podem funcionar no plano Spark.

## Configuração no Firebase Console

1. Crie um projeto Firebase e registre um app Web.
2. Em **Authentication → Sign-in method**, ative o provedor **Google**.
3. Em **Authentication → Settings → Authorized domains**, autorize o domínio final do GitHub Pages. Para um site de projeto, autorize `usuario.github.io`; confira também o caminho publicado.
4. Crie o banco **Cloud Firestore**.
5. Publique as regras de `firestore.rules` com Firebase CLI ou copie-as para **Firestore → Rules** no Console.
6. Copie `apiKey`, `authDomain`, `projectId` e `appId` da configuração pública do app Web para `firebase-config.js`.

Os valores da configuração Web identificam o app público. Não compartilhe nem coloque no frontend uma chave de service account, chave privada ou segredo de servidor.

## Acesso ao painel VIP

O menu **Administração VIP** aparece para a conta verificada `frostsensi5@gmail.com`. O painel permite conceder, editar e remover VIP e lista nome, e-mail, status, plano, data de início e vencimento. Os únicos planos são mensal (R$ 35,00) e anual (R$ 300,00); o vencimento é calculado pela duração a partir da data de início. A conta escolhida precisa ter entrado ao menos uma vez depois da instalação deste diretório.

As regras do Firestore repetem a autorização no servidor: somente o administrador verificado pode listar contas, listar VIPs e alterar/remover concessões. Cada jogador só pode ler seu próprio registro VIP; não pode alterar a própria concessão. Os dados de jogo não são acessíveis por esse painel.

Esse escopo usa Firestore e não precisa de Storage nem Cloud Functions. A página de planos abre uma conversa de WhatsApp com o plano e o preço já preenchidos. Não há cobrança automática: após combinar e confirmar o pagamento, o administrador registra o VIP no painel.

## Publicar as regras

Com Firebase CLI instalado e autenticado, a partir desta pasta:

```sh
firebase use SEU_PROJECT_ID
firebase deploy --only firestore:rules
```

O `firebase.json` já aponta para `firestore.rules`. Confira o projeto ativo antes de publicar.

## Observações

- Hospede os arquivos estáticos no GitHub Pages por HTTPS; o Firebase atende autenticação e os dois conjuntos de documentos.
- Usuários e VIPs só aparecem no painel quando o app consegue conectar ao Firestore e as regras já foram publicadas.
- Dados de jogo antigos continuam no navegador e não são sincronizados. O backup JSON continua sendo o meio manual de transportar esses dados.
- Se o usuário não conseguir abrir a tela administrativa, confira o e-mail verificado da conta, domínio autorizado, Firestore criado e regras publicadas.
