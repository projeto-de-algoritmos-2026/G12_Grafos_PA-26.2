# IMDb Graph Explorer

## Integrantes

| Nome                              | Matrícula  |
|------------------------------------|------------|
| Mateus Vieira Rocha da Silva       | 221008703  |
| Caio Alexandre Ornelas Silva       | 221007644  |

## Disciplina

**Projeto de Algoritmos** — Turma T1, 2026.2

Universidade de Brasília (UnB) | Faculdade de Ciências e Tecnologias em Engenharia (FCTE)

Professor: Mauricio Serrano

## Sobre o projeto

O **IMDb Graph Explorer** é uma aplicação web (front-end) desenvolvida como trabalho da disciplina de Projeto de Algoritmos, com o objetivo de aplicar conceitos de teoria dos grafos na prática.

Utilizando um dataset do IMDb, o projeto modela atores e filmes como um grafo: cada **ator** é representado por um nó, e uma **aresta** conecta dois atores caso eles já tenham atuado juntos em algum filme. A aplicação permite que o usuário selecione dois atores (via dropdown com busca) e calcule o **caminho mais curto** entre eles usando o **algoritmo de Dijkstra**, exibindo o resultado de forma visual no grafo, com os nós e conexões do caminho encontrado destacados.

## Foto de Exemplo

![exemplo 01](/assets/example_01.png)

![exemplo 02](/assets/example_02.png)

## Vídeo

[Vídeo](https://youtu.be/7We7vJPGce8?si=_3eha2SB_AGrIAll)

## Peso das arestas

Cada aresta liga dois atores que atuaram juntos e recebe um peso inteiro calculado a partir da quantidade de filmes em comum entre eles:

```
peso(u, v) = max(1, round(100 / f(u, v)))
```

Onde `f(u, v)` é o número de filmes em que os dois atores atuaram juntos (sempre ≥ 1).

Quanto mais filmes dois atores compartilham, mais "próximos" eles são e menor fica o peso da aresta, fazendo o Dijkstra preferir conexões mais fortes. O peso é limitado a no mínimo 1 para que nunca haja aresta de custo zero.

| Filmes em comum | Peso da aresta |
|-----------------|----------------|
| 1               | 100            |
| 2               | 50             |
| 3               | 33             |
| 5               | 20             |
| 10              | 10             |
| 100 ou mais     | 1              |

O custo total de um caminho é a soma dos pesos das arestas percorridas, e o Dijkstra busca o caminho de menor custo total entre os dois atores selecionados.

## Tecnologias

- [Nuxt.js](https://nuxt.com/) (Vue.js)
- [Tailwind CSS](https://tailwindcss.com/)
- [Node.js](https://nodejs.org/en) (**v22 LTS**)

## Como rodar o projeto

```bash
# instalar dependências
npm install

# rodar em modo de desenvolvimento (http://localhost:3000)
npm run dev
```
