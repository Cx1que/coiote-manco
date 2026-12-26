# Coiote Manco

Pôquer Texas Hold'em em 3D, num saloon de desenho animado do velho oeste, para 2 a 5 amigos. Cada pessoa
monta um personagem, senta à mesa em primeira pessoa e joga enquanto provoca os outros. Os amigos entram por
um link, sem criar conta, no celular ou no computador.

Para colocar na internet, siga o [COLOCAR-NO-AR.md](COLOCAR-NO-AR.md).

## Rodar

Precisa do Node 22.12 ou mais novo.

```bash
npm install
npm run dev        # servidor e jogo juntos, em http://localhost:5173
npm test           # regras do pôquer, servidor e conexão
npm run typecheck
```

Para testar sozinho, sente à mesa e abra o mesmo endereço, com o `?mesa=` no fim, em outra aba. Cada aba
conta como uma pessoa.

Para jogar com quem está na mesma rede Wi-Fi, sem hospedar nada:

```bash
npm run build
npm start          # mostra o endereço para abrir no celular
```

Abra você também pelo endereço da rede (`http://192.168...`), e não por `localhost`. Assim o link do
convite funciona nos outros aparelhos.

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `compartilhado/src` | Regras do jogo e mensagens, usadas pelo servidor e pela tela. |
| `compartilhado/src/regras.ts` | Quantas pessoas, fichas iniciais, blinds, tempo por jogada e recarga. |
| `compartilhado/src/combinacoes.ts` | Qual combinação ganha de qual, e os exemplos da tabela que aparece no jogo. |
| `compartilhado/src/potes.ts` | Divisão do pote, com os potes separados de quem foi all-in. |
| `compartilhado/src/mensagens.ts` | Tudo o que o jogo e o servidor dizem um ao outro. |
| `servidor/src/MesaAoVivo.ts` | Uma mesa: tempo, mão, quem caiu e quem voltou. |
| `servidor/src/Salao.ts` | Todas as mesas abertas, cada uma com o seu código. |
| `servidor/src/lerMensagem.ts` | Confere tudo o que chega da rede antes de usar. |
| `cliente/src/conexao` | Conversa com o servidor, volta sozinha quando cai e monta o convite. |
| `cliente/src/cena` | Mesa, cartas, fichas, câmera e efeitos (React Three Fiber). |
| `cliente/src/cena/desenho` | O traço do jogo: as formas, como elas viram uma malha só e a tinta que pinta tudo. |
| `cliente/src/cena/saloon` | Paredes, balcão, móveis e cartazes. |
| `cliente/src/cena/personagem` | Rostos, cabelos, barbas, roupas e chapéus; em `poses.ts`, os emotes, as reações e os gestos. |
| `cliente/src/interface` | Cartas do canto, tabela de combinações, botões, placar, convite e editor de personagem. |
| `cliente/src/som` | Efeitos e a música, tocados por instrumentos feitos em código. |
| `cliente/src/recursos` | As duas únicas imagens do jogo: o baralho e as placas da parede. |

## Por que ele roda em celular simples

- **Quase tudo é desenhado em código.** Personagens, móveis, fichas e copos são montados com formas simples
  quando a página abre. O jogo inteiro baixa menos de 1 MB.
- **Uma tinta só** (`desenho/tinta.ts`). A luz tem três degraus, como em desenho animado, e o contorno já faz
  parte da malha. Não há sombra calculada, reflexo nem filtro na tela inteira.
- **Poucos desenhos por quadro.** Cada personagem é um corpo e um rosto, as 52 cartas saem juntas e o saloon
  parado é uma malha só (`juntarPecas`).
- **Ritmo controlado** (`QualidadeAutomatica.tsx`). O jogo para nos 60 quadros por segundo, mesmo em tela de
  120, e baixa a nitidez sozinho se o aparelho não acompanhar.

Para mexer no visual: as cores que a pessoa escolhe ficam em `compartilhado/src/personagem.ts`; as roupas, em
`personagem/roupas.ts`; os móveis, em `saloon/objetos.ts`.

## Como o multiplayer funciona

- **Só o servidor conhece o baralho.** Ele embaralha com sorteio criptográfico a cada mão.
- **Cada pessoa recebe uma mesa diferente.** Vão para ela só as próprias cartas e as comunitárias. As dos
  outros chegam ao navegador sem naipe nem valor (`mostrarMesaPara`), então não adianta espiar. Elas só
  aparecem no fim da mão, e apenas as de quem ficou até lá.
- **O navegador só faz pedidos.** Quem decide se a jogada vale, e de quem é a vez, é o servidor.
- **Cada link é uma mesa.** O código (`?mesa=espora-4821`) não vence: se a mesa já fechou, ela reabre com o
  mesmo código.
- **Quem cai não perde a cadeira na hora.** Ela fica guardada por 10 minutos. Se era a vez da pessoa, o
  servidor passa por ela, ou desiste se houver aposta, para não travar os outros.
- **As mesas vivem na memória.** Se o servidor reinicia, todo mundo senta de novo sozinho, com 1.000 fichas.

## Regras desta mesa

- Texas Hold'em sem limite, de 2 a 5 jogadores, cada um com 1.000 fichas. Os blinds são 10 e 20.
- A mão começa assim que duas pessoas estão sentadas. Quem chega depois entra na mão seguinte.
- Com só duas pessoas, quem tem o botão paga o small blind, fala primeiro antes do flop e por último depois.
- 20 segundos por jogada. Se o tempo acabar, a pessoa passa; se houver aposta para pagar, desiste.
- Quem fica sem fichas recebe 500 e joga de barril até voltar a ter 1.000.
- Quem levanta no meio da mão perde o que já apostou.

## De onde vieram as peças

- Os personagens, o saloon, o baralho, os cartazes e os sons foram feitos para este jogo.
- As letras são Rye e Rokkitt, com a licença aberta SIL OFL 1.1.
