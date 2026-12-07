# JapanFlow Inventário — PWA (fase 3)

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
- As regras candidatas de inventories restringem histórico e gravações, preservando a consulta de prateleiras em andamento do banner do ERP. Precisam passar no emulador e ser conciliadas com as regras efetivamente publicadas antes de qualquer deploy. As regras de tarefas, notificações e popups não foram alteradas.
- Ícone provisório: launcher oficial de 192 px reaproveitado do Android. Validar ícone dedicado antes da distribuição.

## Instalação

Somente após homologação e configuração de Hosting separado: abrir a URL HTTPS de inventory.html no Safari e usar Compartilhar > Adicionar à Tela de Início. Não é um IPA.

## Hospedagem dedicada — roteiro de homologação

O arquivo firebase.inventory.json contém somente Hosting, com target inventory e saída dist-inventory. Não altera firebase.json nem o site principal. O projeto correto é japanflow-erp (o default do .firebaserc é outro projeto).

1. npm run inventory:build
2. npx firebase hosting:sites:list --project japanflow-erp
3. Se não existir site dedicado, criar um ID globalmente disponível, por exemplo:
   npx firebase hosting:sites:create japanflow-inventory --project japanflow-erp
4. Confirmar que o ID pertence ao projeto correto e NÃO é o site do ERP ou dos motoboys.
   npx firebase target:apply hosting inventory japanflow-inventory --project japanflow-erp
5. Validar regras no emulador:
   npx firebase emulators:exec --only firestore --project demo-japanflow-inventory "node --test scripts/inventory-rules.test.cjs"
6. Somente após revisão das regras em produção e autorização para usar o backend, publicar um preview:
   npx firebase hosting:channel:deploy iphone-qa --only inventory --expires 7d --config firebase.inventory.json --project japanflow-erp

O preview tem HTTPS, mas NÃO isola os dados: usa o backend configurado nas variáveis VITE. Não executar inventários fictícios no backend real. Validar domínio do preview no Firebase Auth, App Check e CORS da API; não desativar proteções. O domínio definitivo inventario.japanflow.com.br deve ser adicionado ao site dedicado após homologação. Não aplicar regras da branch integralmente em produção sem comparação com as regras atuais e teste de regressão.

A fase 3 usa transações Firestore para iniciar, salvar, finalizar e cancelar. A finalização confirma o estado atual e grava localização pendente, tarefa, notificação e remoção do aviso na mesma transação. A interface bloqueia ações concorrentes e gravações sem conexão detectada. Testar no emulador antes da publicação.

Teste das operações (sem dados reais):

    npx firebase emulators:exec --only firestore --project demo-japanflow-inventory "npm run test -- src/lib/inventoryOperations.test.ts"

Após aprovação de todos os testes e conciliação das regras publicadas, publicar apenas Hosting no target dedicado:

    npx firebase deploy --only hosting:inventory --config firebase.inventory.json --project japanflow-erp

O link permanente do site já criado é https://japanflow-inventory.web.app. O preview não migra automaticamente a instalação existente; reinstalar a partir do endereço permanente.
