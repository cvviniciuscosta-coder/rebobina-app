<div align="center">

<img src="public/topo_semleg.png" alt="Rebobina" width="320" />

### *Rebobine o que você viveu.*

Um estúdio de bolso que transforma vídeos soltos da galeria em **fitas de memória**:
editadas no ritmo da música, com textura de VHS, Hi8 ou Super 8, e sem enviar nada para a nuvem.

**[▶ Abrir o Rebobina](https://rebobina-app.netlify.app/)** · sem cadastro · funciona no celular e no computador

<img src="docs/rebobina.gif" alt="Uma fita gravada pelo Rebobina: abertura com título no visor do videocassete e cortes entre estrada, cidade e festa" width="560" />

</div>

---

## O que é

O Rebobina troca a linha do tempo de um editor de vídeo pelo ritual de **gravar uma fita**. Você junta até 30 vídeos, escolhe uma música e o app monta os cortes sozinho, no clima dos videoclipes caseiros dos anos 90. Depois é só assistir, ajustar o que quiser vendo o resultado na TV e guardar a fita na estante.

Tudo acontece **dentro do navegador**: os vídeos nunca saem do aparelho.

<p align="center">
  <img src="docs/estudio.jpg" alt="Estúdio do Rebobina no computador: TV com a prévia, controles de reprodução e a grade de visuais da fita" width="880" />
</p>

## Por que ele existe

- **O cemitério da galeria.** Todo mundo filma dezenas de trechos curtos de viagens, shows e encontros, mas eles ficam esquecidos porque editar dá trabalho.
- **A frieza dos editores.** Os apps de edição são cheios de camadas e barras técnicas, ou de templates que deixam tudo com cara de anúncio.
- **O ritual analógico.** Gravar uma fita, montar um CD ou revelar um filme transformava registros comuns em objetos com começo, meio, fim e clima próprio. O Rebobina devolve esse ritual: em vez de "exportar um MP4", você **grava uma fita** e **guarda na estante**.

## Como funciona

| | |
|---|---|
| **1. Gravar uma fita nova** | Dê um nome, escolha os vídeos (do celular, da Handycam ou da Cyber-shot) e uma música, ou use uma das trilhas chillwave da própria Rebobina. Sem vídeos à mão? O botão **Ver com vídeos de exemplo** monta uma fita de demonstração. |
| **2. O app monta sozinho** | Ele ouve a música e encontra o andamento (BPM), assiste aos vídeos para escolher os melhores trechos (evitando os escuros, tremidos e fora de foco), lê a data em que cada vídeo foi gravado e o nome da música, e distribui as cenas sem repetir trechos. |
| **3. Estúdio** | A prévia roda numa TV, já com o efeito final. Em três passos você ajusta o **Estilo**, o **Ritmo** dos cortes e a **Trilha**, e liga ou desliga o visor do videocassete, o título e o fade. |
| **4. Gravar e guardar** | A fita é gravada em MP4 para TV (16:9), para celular (9:16) ou nos dois formatos, com o tempo que falta sempre à vista. No celular, o botão principal já abre o compartilhar para os Stories e o WhatsApp. Cada fita guardada ganha uma capinha na estante. |

<p align="center">
  <img src="docs/celular-inicio.jpg" alt="Tela inicial no celular" width="200" />
  <img src="docs/celular-estudio.jpg" alt="Estúdio no celular" width="200" />
  <img src="docs/celular-gravando.jpg" alt="Gravando a fita" width="200" />
  <img src="docs/celular-final.jpg" alt="Fita pronta para baixar e enviar" width="200" />
</p>

## O que dá para ajustar

- **Visual da fita**: oito aparências inspiradas em suportes reais (Fita VHS, Hi8, Digital Cyber-shot, Descartável, Super 8, Verão, P&B e Original) e quatro receitas completas (Mormaço, Palco roxo, Verão e Cinema P&B).
- **Cor da luz**: roxo, magenta, verde, âmbar ou mudando a cada cena.
- **Luz estourando**: de vez em quando a luz queima a imagem na troca de cena, como filme velho.
- **Janela da imagem**: tela cheia, 4:3 caseiro ou tarjas de cinema.
- **Desgaste**: SP (limpinha), LP ou EP (gravada mil vezes).
- **Ritmo**: Contemplativo, Passeio e Verão (cortes soltos, como nos clipes de referência), ou No compasso e Agitado (cortes na batida).
- **Visor do videocassete**: SP/PLAY e contador com letra de pixel própria, em tamanho grande ou pequeno, mais título e data na abertura.
- **Trilha**: música inteira, 1 minuto ou 30 segundos (o app escolhe a parte mais forte e termina na batida). Também dá para usar o som de um vídeo seu como trilha.
- **Assinatura**: o logo do Rebobina como marca d'água nos últimos segundos, opcional.

<p align="center">
  <img src="docs/ritmo.jpg" alt="Passo Ritmo: estilos de corte com a média de duração das cenas" width="880" />
</p>

## As referências

O jeito de cortar e a textura do Rebobina vieram da análise de videoclipes de referência. Medimos a duração das cenas, onde caem os cortes e as cores de cada um, e transformamos isso em ritmos e receitas:

| Referência | O que tem | Virou no app |
|---|---|---|
| Marcelo Camelo, *Teus Olhos* | cenas longas (~6 s), cortes fora da batida, janela 4:3 | ritmo **Contemplativo** |
| Terno Rei, *Violeta (Live Session)* | luz roxa de palco, visor discreto, imagens sobrepostas | receita **Palco roxo** |
| Little Joy, *Next Time Around* | cenas rápidas (~1,7 s), cor quente, câmera na mão | ritmo e textura **Verão** |
| SILVA, *É Preciso Dizer* | preto e branco, tarjas de cinema, dupla exposição | ritmo **Passeio** e receita **Cinema P&B** |
| *Back to 1996* (vaporwave) | sintetizadores, chiado de fita | as trilhas da Rebobina |

## Por dentro

- **TypeScript + Vite**, sem framework de interface.
- **Motor de cor próprio em WebGL2**: vários passes de shader simulam sangramento de cor, aberração cromática, halation, tracking, ruído de cabeçote, grão, scanlines, vinheta, banho de cor e luz queimando. O mesmo motor desenha a prévia, as miniaturas e o vídeo final, então o que você vê é o que você grava.
- **Gravação com WebCodecs** ([Mediabunny](https://mediabunny.dev)): decodifica os trechos, aplica o shader quadro a quadro e codifica em H.264 + AAC. Nos navegadores sem WebCodecs, o app usa o **FFmpeg.wasm** (que também converte vídeos HEVC e AVI de câmeras antigas).
- **Web Audio**: detecção de andamento por autocorrelação de onsets e síntese das trilhas chillwave e da rádio de espera.
- **Análise dos vídeos** no próprio navegador: brilho, nitidez (laplaciano) e movimento de cada trecho, para escolher os melhores momentos.
- **Letra do visor desenhada à mão** (pixels de 5×7) com brilho, franja de cor e rastro de cabeçote.
- **Local-first**: as fitas gravadas ficam no armazenamento privado do navegador (OPFS); o app funciona offline como PWA.

```
src/
├── main.ts            telas, estado e eventos
├── ui/                ícones
├── domain/            fita, receitas, planejador de cortes, trecho da música, acabamento
├── audio/             análise de ritmo, trilhas da Rebobina, rádio
├── media/             motor de cor (WebGL2), gravação (WebCodecs e FFmpeg), análise de takes,
│                      letra do visor, metadados, estante (OPFS)
└── styles/            CSS
public/exemplos/       vídeos de exemplo (cenas desenhadas para o projeto)
```

## Rodar no seu computador

Precisa do [Node.js](https://nodejs.org) 20.19 ou mais novo.

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm run build    # gera a versão de produção em dist/
```

Funciona melhor no Chrome e no Edge, que têm a gravação rápida por WebCodecs. No iPhone (Safari) o app está em teste: vídeos em HEVC/HDR são lidos pelo player do próprio Safari quando o WebCodecs não aceita o formato.

## Privacidade

Os vídeos e a música são lidos e processados no seu aparelho. Nada é enviado para servidores, e não existe conta nem rastreamento.

## Licença

[MIT](LICENSE). Os vídeos de exemplo foram desenhados para o projeto e seguem a mesma licença.
