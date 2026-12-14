# Estado do projeto — Frost Sensi

**Atualizado em:** 13 de dezembro de 2026  
**Fase:** protótipo PWA com login Google, painel de gestão VIP, temas claro/escuro e interface responsiva.

## Escopo atual

Frontend estático para jogadores de Free Fire, preparado para GitHub Pages. O login é somente com Google. O perfil de jogo, dados do aparelho, configurações e histórico continuam locais; o Firestore guarda apenas o diretório de contas e os registros VIP. A conta administradora é `frostsensi5@gmail.com`.

## Concluído

- Identidade visual Frost Sensi em preto, azul elétrico e tons de gelo, com molduras nos logos e favicon baseado na arte fornecida.
- Layout responsivo, navegação móvel, suporte PWA e cache da interface v14.
- Login Google por pop-up e apresentação do nome e foto Google; avatar enviado manualmente permanece no dispositivo.
- Painel administrativo para conceder, editar e remover VIP, com lista de contas, status, plano, início, vencimento e métricas gerais.
- O plano e o estado VIP também aparecem no perfil do jogador e na página de planos após consultar o Firestore.
- Regras Firestore preparadas para limitar o painel ao e-mail administrador verificado e impedir que jogadores editem o próprio VIP.
- Opções de tema claro e escuro salvas neste dispositivo.
- Avatar circular no cabeçalho e ícones de navegação com contraste reforçado.
- Gerador local, biblioteca de sensibilidades, histórico, comparação e backup JSON.
- Guia `FIREBASE_SETUP.md` com etapas para ativar Auth, criar Firestore e publicar regras. Não se usa Storage ou Cloud Functions para o painel VIP desta versão.

## Configuração pendente no Firebase

1. Criar projeto Firebase, ativar Google Authentication e autorizar o domínio final do GitHub Pages.
2. Criar Cloud Firestore e publicar `firestore.rules`.
3. Conferir os valores públicos de configuração Web em `firebase-config.js`.
4. Publicar a versão e confirmar o login, a escrita do diretório de contas e a gestão VIP no domínio final.

Até Firestore e regras estarem ativos, o painel administrativo não consegue carregar contas nem gravar VIP. Uma conta aparece no painel depois que entrar com Google e seu diretório for salvo.

## Limites atuais

- Há dois planos no site: mensal por R$ 35,00 e anual por R$ 300,00. O botão de cada plano abre o WhatsApp com a mensagem correspondente; o pagamento e a ativação são tratados manualmente.
- A duração escolhida calcula o vencimento no painel administrativo: um mês para Mensal e doze meses para Anual.
- Dados de jogo não são sincronizados entre aparelhos; continuam em `localStorage` e podem ser exportados por backup JSON.
- O painel consulta apenas `userDirectory` e `vipEntitlements`; não lê perfil de jogo, aparelho, sensibilidades ou histórico.
- Sem Storage, fotos Google são carregadas pela URL do provedor; avatar enviado manualmente continua local.
- O escopo do painel VIP pode usar Firestore no Spark, sem Cloud Functions.
- O endereço e repositório final do GitHub Pages ainda precisam ser definidos e autorizados.

## Verificações desta edição

- Nenhum teste automatizado ou validação em navegador/aparelho foi executado nesta edição.
- As regras estão preparadas no projeto, mas ainda precisam ser publicadas no Firebase real.

## Arquivos principais

- `index.html`, `style.css`, `frost-brand.css`, `theme.css`: estrutura e aparência.
- `auth.js`, `firebase-config.js`: login Google e conexão com Firebase.
- `script.js`: páginas, dados locais, gestão VIP e escolha de tema.
- `firestore.rules`, `firebase.json`: permissões e publicação das regras.
- `manifest.json`, `sw.js`: instalação PWA e cache da interface.
