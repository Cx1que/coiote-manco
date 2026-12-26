# Colocar o Coiote Manco no ar

O jogo é um programa só: o mesmo servidor entrega a página e comanda as mesas. Aqui ele vai para o
Render, no plano gratuito. O arquivo `render.yaml` já traz toda a configuração.

## 1. Mandar o código para o GitHub

Crie um repositório vazio em <https://github.com/new> chamado `coiote-manco`. Pode ser privado. Depois,
dentro da pasta do projeto:

```bash
git init -b main
git add .
git commit -m "Coiote Manco"
git remote add origin https://github.com/SEU-USUARIO/coiote-manco.git
git push -u origin main
```

## 2. Criar o servidor no Render

1. Entre em <https://dashboard.render.com> e crie a conta. Os recursos gratuitos não pedem pagamento.
2. Clique em **New** e depois em **Blueprint**.
3. Clique em **Connect** no repositório `coiote-manco`. Se ele não aparecer, autorize o Render a vê-lo.
4. Dê um nome ao Blueprint, confira se a branch é `main` e clique em **Deploy Blueprint**.
5. Espere o serviço `coiote-manco` ficar **Live**. O endereço aparece na página dele e termina em
   `.onrender.com`.

## 3. Conferir antes de chamar os amigos

Abra o endereço. A página cria uma mesa e põe o código dela no fim do endereço, como em
`?mesa=espora-4821`. Copie esse endereço completo para mais duas abas e sente em cada uma com um nome
diferente. Cada aba conta como uma pessoa, então a mão começa quando a terceira senta.

## 4. Chamar os amigos

Sente à mesa e toque em **Chamar amigos**. No celular abre a janela de compartilhar, com o WhatsApp e os
outros aplicativos; no computador o link é copiado. Quem abrir o link cai na mesma mesa, sem criar conta.

O link não vence. Vale guardar o da turma e usar sempre o mesmo.

## O que esperar do plano gratuito

- **O saloon dorme.** Depois de 15 minutos sem ninguém, o Render desliga o servidor. Quem abrir o link em
  seguida espera cerca de 1 minuto. Com alguém na mesa ele não dorme.
- **As fichas não ficam guardadas.** Quando o servidor dorme, reinicia ou recebe uma versão nova, todo
  mundo volta com 1.000 fichas e o placar zera. Quem estava jogando senta de novo sozinho.
- **São 750 horas por mês**, somando todos os serviços gratuitos da sua conta.
- **A primeira visita baixa menos de 1 MB.** Depois disso o navegador guarda os arquivos e abre na hora.

## Atualizar o jogo

Todo `git push` na `main` coloca a versão nova no ar. Evite fazer isso no meio de uma partida: as mesas
abertas recomeçam.

## Se algo der errado

| O que acontece | O que fazer |
| --- | --- |
| O serviço fica **Failed** | Abra **Deploys** no serviço e leia o registro. Rode `npm ci && npm run build` no seu computador para ver se o erro se repete. |
| A página fica em "O saloon não respondeu" | O servidor está acordando ou reiniciando. A página tenta de novo sozinha; se passar de 2 minutos, veja o registro em **Deploys**. |
| "Uma parte do saloon não chegou" | A internet falhou no meio do download. Toque em **Tentar de novo**. |
| Cada amigo cai em uma mesa diferente | Eles abriram o endereço puro. Mande o link do botão **Chamar amigos**, que termina em `?mesa=` e o código. |
| "Você está em outra aba" | A mesma cadeira foi aberta duas vezes. Escolha em qual aba jogar. |
| O jogo está travando | Feche outras abas pesadas e confira se a aceleração de hardware do navegador está ligada. Em aparelho mais simples o jogo baixa a qualidade sozinho. |

## Outra hospedagem

Qualquer uma que rode Node 22.12 ou mais novo e aceite WebSocket serve. Montar: `npm ci --include=dev &&
npm run build`. Ligar: `node servidor/dist/index.js`. A porta vem da variável `PORT`. Use uma instância
só: as mesas ficam na memória dela.
