# JapanFlow Inventário — PWA (fase 1)

Entrada independente, sem Capacitor iOS e sem alteração do build normal. O módulo reutiliza InventoryPage, autenticação Firebase, proteção de rede e troca obrigatória de senha. A leitura existente é por foto da etiqueta enviada à API, não um leitor contínuo de código de barras.

## Desenvolvimento e build

Na raiz do repositório:

- npm run inventory:dev — abrir http://localhost:8082/inventory.html
- npm run typecheck
- npm run test -- src/inventory-pwa/inventoryAccess.test.ts
- npm run inventory:build — saída dist-inventory/inventory.html
- npm run inventory:preview — abrir http://localhost:8082/inventory.html

Usa as variáveis VITE do projeto existente; não copie segredos. Não execute deploy do firebase.json atual: ele aponta para o ERP. A hospedagem separada e o domínio HTTPS ainda precisam ser configurados, incluindo origens permitidas no Firebase, App Check e API de etiquetas.

## Homologação obrigatória

- Conta ativa de estoque, administrador e usuário de relatórios; negar demais perfis/inativos.
- Rede da empresa, rede externa permitida/negada, sessão restaurada e logout.
- Safari iPhone: instalar pela tela inicial, câmera traseira, foto HEIC/JPEG, API de etiquetas, digitação manual, teclado, modal e safe areas.
- Iniciar, salvar localização, retomar, finalizar e cancelar em ambiente de testes; verificar tarefa e notificações.
- Não testar gravações na produção sem autorização.
- Sem service worker/cache de inventário e sem promessa de modo offline. Não há recarga automática durante contagem.
- Antes de publicar, revisar regras Firestore de inventories e operações vinculadas: o gate de interface não é uma autorização de servidor. O fallback genérico existente permite operações a contas ativas; não foi alterado nesta fase.
- Icone provisório: launcher oficial de 192 px reaproveitado do Android. Validar ícone dedicado antes da distribuição.

## Instalação

Somente após homologação e configuração de Hosting separado: abrir a URL HTTPS de inventory.html no Safari e usar Compartilhar > Adicionar à Tela de Início. Não é um IPA.
