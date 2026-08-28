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

## Tecnologias

- [Nuxt.js](https://nuxt.com/) (Vue.js)
- [Tailwind CSS](https://tailwindcss.com/)

## Como rodar o projeto

```bash
# instalar dependências
npm install

# rodar em modo de desenvolvimento (http://localhost:3000)
npm run dev
```
