# Caixa do Volante

Controle financeiro para motorista de aplicativo: lançamento diário de receitas, quilometragem e despesas, saldo da operação, meta do dia e valor mínimo por km e por hora para aceitar uma corrida.

Serve para três situações, escolhidas no plano: carro alugado com limite de km (com o excedente cobrado à parte), carro alugado com km livre e carro próprio ou financiado (parcela, seguro, IPVA e manutenção no lugar do aluguel). Quem mora longe de onde trabalha informa o deslocamento de casa até a área de trabalho: esses km saem dos km de trabalho e aparecem como despesa, e o tempo do trajeto entra no rendimento por hora.

Também faz o fechamento do mês, mostra a evolução semana a semana em gráficos, avisa da manutenção pelo hodômetro, mede o consumo real de cada combustível (em cada abastecimento o motorista marca se pôs gasolina, etanol ou GNV, e o app divide os km rodados até o abastecimento seguinte pela quantidade posta), passa a usar essa medida nas contas quando ela fica firme, compara etanol, gasolina e GNV pelos preços do posto, lembra de separar o aluguel e aceita o valor cobrado em cada semana quando ele foge do valor do plano.

É um app de página única que se instala na tela de início do telefone e funciona sem internet.

## Leitor de ofertas no iPhone

Uma página web não enxerga a tela de outro app, então a leitura das ofertas da Uber e da 99 é feita por um Atalho da Apple, que o motorista monta uma vez: dois toques atrás do iPhone tiram um print, o iPhone extrai o texto e o Atalho mostra um aviso com o valor por km, o valor por hora, a nota do passageiro, o lucro depois do combustível e se a oferta passa nos mínimos do plano.

A conta roda dentro do Atalho, em uma ação do app gratuito Actions (de Sindre Sorhus, para iOS 26 ou mais novo). O código dessa ação é gerado na aba **Rua**, já com os mínimos e o custo do combustível do plano, e o passo a passo fica no mesmo cartão. A captura, a extração do texto e a conta rodam no próprio iPhone. A leitura foi montada a partir de ofertas reais dos dois apps e está coberta pelos testes; quando a tela de um deles muda e a leitura falha, o aviso mostra o texto lido para ela ser ajustada.

## Instalar no iPhone

1. Abra o endereço do app no Safari.
2. Toque em Compartilhar e depois em **Adicionar à Tela de Início**.
3. Abra pelo ícone novo. Ele roda em tela cheia.

No Android, abra no Chrome e toque em **Instalar app** no menu.

## Onde ficam os dados

Os lançamentos ficam guardados só no aparelho, no armazenamento do próprio navegador. Na aba **Plano** há uma cópia de segurança em texto, para guardar ou levar a outro aparelho.

A cópia automática na nuvem é opcional e vem desligada. Quem liga informa um repositório particular do próprio GitHub e uma chave de acesso limitada a esse repositório. A partir daí o app envia uma cópia a cada lançamento salvo. A chave fica guardada só no aparelho e só é enviada ao GitHub, e o app recusa repositório público. Sem essa cópia ligada, nada é enviado para a internet.

## Pastas

- `docs/`: o app publicado (página, ícones, manifesto e o arquivo que permite abrir sem internet).
- `fonte/`: a página de origem, o script que monta `docs/` e os testes das contas.

Para montar de novo depois de alterar a página:

```
node fonte/montar-app.js fonte/controle-motorista.html docs
node fonte/teste-contas.js fonte/controle-motorista.html
```
