# Estado do projeto — Frost Sensi

**Atualizado em:** 13 de dezembro de 2026  
**Fase:** protótipo PWA estático com login Google, Firestore por conta, painel VIP e interface responsiva.

## Escopo

O frontend é preparado para GitHub Pages. Login apenas com Google. O Firestore guarda dados de cada conta e concessões VIP; `localStorage` mantém uma cópia isolada por UID para uso no aparelho. Administrador VIP: `frostsensi5@gmail.com`.

## Concluído nesta revisão

- Sincronização de perfil, aparelho, tema, recomendação atual, biblioteca e histórico em `players/{uid}` e subcoleções, com cópia local separada por usuário.
- Carregamento dos dados junto do login, gravação automática com atraso curto e tentativa de envio ao sair; o indicador mostra sincronização ou cópia local pendente.
- Migração dos dados legados deste navegador para a primeira conta que entrar nele; dados sem conexão ficam em fila local e são reconciliados ao voltar online.
- Avatar manual reduzido para WebP de até 320 px antes de sincronizar, sem precisar de Storage.
- Botão de menu móvel com ícone visível e atalho separado de engrenagem para Configurações.
- Mais controles para todos no gerador: intensidade da correção e perfil sugerido do botão de disparo.
- Limite mensal definido: 5 recomendações grátis e 25 com VIP ativo; contador por conta no Firestore e cópia local, independente do histórico.
- Status e vencimento do VIP aparecem com destaque na tela inicial, perfil e planos.
- Patrocínios Egoísta e Rick, criador Oliver Manoel e parceria Pegasus Websites.
- Identidade visual Frost Sensi em preto, azul elétrico e tons de gelo; avatar circular, ícones da navegação com contraste, tema claro/escuro e favicon do logo.
- Painel administrativo protegido por regra Firestore, com concessões mensal/anual, vencimento automático, lista e métricas gerais.

## Ativação no Firebase ainda necessária

1. Confirmar que a configuração pública Web em `firebase-config.js` aponta para o projeto Firebase escolhido.
2. Ativar Google Authentication, criar Cloud Firestore e autorizar o domínio GitHub Pages.
3. Publicar `firestore.rules` no mesmo projeto e publicar o site atualizado por HTTPS.
4. Entrar com Google para registrar cada conta no diretório e validar a leitura e gravação do perfil.

O código já implementa a integração cliente do Firestore; login e sincronização dependem de um projeto ativo, Firestore criado e regras publicadas.

## Pendências de produto e publicação

- Definir o benefício concreto que será exclusivo do VIP. As configurações novas do gerador ficam disponíveis para todas as contas.
- Confirmar escala e calibrar regras do gerador com jogadores/aparelhos reais; os ajustes continuam identificados como heurísticas iniciais.
- Definir repositório, branch/pasta e URL final do GitHub Pages, e autorizar o domínio Google.
- Configurar e publicar as regras Firebase e verificar a conexão real do projeto.
- Testar login, sincronização entre aparelhos, modo sem conexão, painel VIP e interface em celulares reais após publicar.
- Completar vídeos e materiais de apresentação, se ainda fizerem parte da entrega do cliente.

## Limites conhecidos

- Sem rede, o app mantém uma cópia por conta no aparelho; a sincronização aguarda conexão. O login Google inicial ainda precisa de internet.
- As regras separam os dados pelo UID da conta. O administrador de VIP não consegue ler configurações nem histórico de jogadores.
- O avatar enviado é comprimido e gravado no Firestore; não há Firebase Storage.
- Pagamento é combinado pelo WhatsApp e a concessão VIP continua manual.
- O PWA em cache mantém a interface; operações da nuvem dependem de Firebase disponível.

## Verificações

Nenhum teste automatizado ou validação em navegador/aparelho foi executado nesta revisão. As regras e o site ainda precisam ser publicados no projeto/domínio real.

## Arquivos principais

- `index.html`, `style.css`, `frost-brand.css`, `theme.css`: interface e identidade visual.
- `auth.js`, `firebase-config.js`: login Google, Firestore, dados de conta e concessões VIP.
- `script.js`: páginas, cópia local, sincronização, gerador e gestão VIP.
- `firestore.rules`, `firebase.json`: regras e publicação do Firestore.
- `manifest.json`, `sw.js`: instalação PWA e cache da interface.
