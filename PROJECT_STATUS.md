# Estado do projeto — Frost Sensi

**Atualizado em:** 13 de dezembro de 2026  
**Fase:** protótipo PWA com bloqueio de entrada Google e perfil Google conectado; login pop-up ajustado após retorno à tela inicial. Sincronização Firestore ainda não integrada.

## Escopo confirmado

Painel responsivo para jogadores de Free Fire, hospedável como frontend estático. A decisão atual é login somente com Google e sincronização dos dados pelo Firebase; ela substitui o requisito anterior de armazenamento exclusivamente local. O endereço do GitHub Pages ainda não foi informado.

## Concluído

- Reorganização visual com a identidade do logo Frost Sensi: noite, preto, azul elétrico e gelo.
- Molduras azul-gelo no logo do menu e no destaque inicial; PNG oficial agora é a única fonte do favicon de aba para evitar conflito com o SVG.
- Manifesto de instalação em `manifest.json`, botão de instalação da PWA, instruções para instalação manual no iPhone e cache atualizado do service worker.
- Navegação agrupada, link para pular ao conteúdo, indicação da tela atual e melhorias de teclado no menu móvel.
- Tipografia, contraste visual, áreas de toque e espaçamento ajustados ao uso móvel.
- Visão geral reduzida a uma ação principal, três métricas e dois atalhos.
- Página “Planos previstos” esclarecida como informativa, sem preços fictícios ou ações que pareçam checkout.
- Lista de pendências do cliente atualizada.
- PRD de trabalho e este registro de estado criados a partir das decisões já disponíveis.
- Guia `FIREBASE_SETUP.md` com passos para criar projeto e app Web; registrado o e-mail administrador `frostsensi5@gmail.com`.
- Tela inicial de login Google com bloqueio fechado: sem sessão, o conteúdo do app fica oculto; sem Firebase configurado, o botão é desativado.
- Nome e foto do Google aparecem no cabeçalho, menu lateral e perfil; avatar escolhido manualmente continua local e tem prioridade. Nenhuma foto é enviada ao Storage.

## Verificações desta edição

- As alterações desta edição não foram executadas nem verificadas em navegador ou aparelho.
- Nenhum teste automatizado foi executado nesta edição.
- As regras Firebase são modelos locais e não foram publicadas em um projeto.

## Pendências para produção

1. Publicar e confirmar o login pop-up no domínio GitHub Pages autorizado.
2. Criar banco Firestore e integrar os dados do app.
3. Criar função agregadora e regras que deem a `frostsensi5@gmail.com` leitura apenas de métricas gerais, sem acesso a documentos individuais.
4. Decidir como migrar dados locais já preenchidos ao primeiro login.
5. Validar regras de segurança Firebase e aviso de privacidade que explique sincronização em nuvem.
6. Validar regras e valores-base do gerador com jogadores e aparelhos definidos.
7. Definir repositório, branch/pasta, URL e responsável pela publicação no GitHub Pages.
8. Instalar e testar a PWA e os fluxos de autenticação/sincronização em Android e iPhone.

## Riscos e limites conhecidos

- O protótipo atual ainda não sincroniza; dados locais podem ser apagados pelo navegador.
- Firebase Auth, banco e regras ainda não foram configurados; o gate bloqueia corretamente, mas não consegue autenticar ninguém até a configuração. O painel terá somente métricas agregadas, sem acesso a documentos individuais.
- A integração deverá enviar os dados à nuvem, substituindo a promessa anterior de armazenamento totalmente local.
- Instalação PWA e abertura offline dependem de primeira visita online por HTTPS e do cache estar concluído.
- Checkout e pagamentos seguem fora do escopo atual.
- O logo PNG original tem cerca de 2,1 MB e permanece sem recompressão nesta edição.

## Como abrir e manter

- Prévia: abrir `index.html` em um navegador.
- PWA/offline: publicar por HTTPS e abrir uma vez online; a nova versão do cache está nomeada `frost-sensi-shell-v12`. `firebase-config.js` é buscado sem cache para refletir a configuração Web quando for preenchida.
- Verificação de sintaxe: `node --check script.js` e `node --check sw.js`.
- Estilos: `style.css` fornece a estrutura; `frost-brand.css` aplica identidade, contraste e adaptações responsivas.
- Marca: `assets/frost-sensi-logo.png` é o original e a fonte única de favicon; `favicon.svg` permanece como emblema do manifesto PWA.
