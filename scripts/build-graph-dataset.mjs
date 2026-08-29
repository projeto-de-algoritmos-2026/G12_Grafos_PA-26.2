#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const rawDir = path.join(rootDir, 'data', 'imdb-raw')
const outputPath = path.join(rootDir, 'public', 'data', 'graph.json')

const ACTING_CATEGORIES = new Set(['actor', 'actress'])
const RELEVANT_TITLE_TYPES = new Set(['movie'])
const NULL_FIELD = '\\N'

const MIN_YEAR = 2006
const MIN_VOTES = 1000

function resolveRawFile(baseName) {
  const gz = path.join(rawDir, `${baseName}.tsv.gz`)
  const plain = path.join(rawDir, `${baseName}.tsv`)
  if (fs.existsSync(gz)) return gz
  if (fs.existsSync(plain)) return plain
  throw new Error(
    `Arquivo ${baseName}.tsv(.gz) não encontrado em ${rawDir}. Baixe os TSVs do IMDb ` +
    '(https://datasets.imdbws.com/) e coloque-os nesse diretório antes de rodar o script.',
  )
}

function openLineStream(filePath) {
  const fileStream = fs.createReadStream(filePath)
  const input = filePath.endsWith('.gz') ? fileStream.pipe(zlib.createGunzip()) : fileStream
  return readline.createInterface({ input, crlfDelay: Infinity })
}

async function readTsv(filePath, onRow) {
  const rl = openLineStream(filePath)
  let header = null
  for await (const line of rl) {
    if (line === '') continue
    const fields = line.split('\t')
    if (!header) {
      header = fields
      continue
    }
    const row = {}
    for (let i = 0; i < header.length; i++) {
      row[header[i]] = fields[i]
    }
    onRow(row)
  }
}

async function buildIndices() {
  const numVotesByTconst = new Map()
  await readTsv(resolveRawFile('title.ratings'), (row) => {
    numVotesByTconst.set(row.tconst, Number(row.numVotes))
  })

  const movieIndexByTconst = new Map()
  const movieTconstById = []
  const movieTitleById = []

  await readTsv(resolveRawFile('title.basics'), (row) => {
    if (!RELEVANT_TITLE_TYPES.has(row.titleType)) return
    if (row.startYear === NULL_FIELD) return
    const startYear = Number(row.startYear)
    if (!Number.isFinite(startYear) || startYear < MIN_YEAR) return
    const numVotes = numVotesByTconst.get(row.tconst) ?? 0
    if (numVotes < MIN_VOTES) return
    const index = movieTconstById.length
    movieIndexByTconst.set(row.tconst, index)
    movieTconstById.push(row.tconst)
    movieTitleById.push(row.primaryTitle)
  })

  const actorIndexByNconst = new Map()
  const actorNconstById = []
  const pairs = new Map()

  function addPair(x, y, movieIndex) {
    const a = x < y ? x : y
    const b = x < y ? y : x
    let inner = pairs.get(a)
    if (!inner) {
      inner = new Map()
      pairs.set(a, inner)
    }
    const existing = inner.get(b)
    if (existing === undefined) {
      inner.set(b, movieIndex)
    } else if (Array.isArray(existing)) {
      existing.push(movieIndex)
    } else {
      inner.set(b, [existing, movieIndex])
    }
  }

  let currentMovieIndex = -1
  let currentCastSet = new Set()
  const flushedMovieIndices = new Set()

  function flushCurrentMovie() {
    if (currentMovieIndex === -1) return
    flushedMovieIndices.add(currentMovieIndex)
    if (currentCastSet.size >= 2) {
      const castArr = Array.from(currentCastSet)
      for (let i = 0; i < castArr.length; i++) {
        for (let j = i + 1; j < castArr.length; j++) {
          addPair(castArr[i], castArr[j], currentMovieIndex)
        }
      }
    }
    currentCastSet = new Set()
  }

  await readTsv(resolveRawFile('title.principals'), (row) => {
    const movieIndex = movieIndexByTconst.get(row.tconst)
    if (movieIndex === undefined) return
    if (!ACTING_CATEGORIES.has(row.category)) return

    if (movieIndex !== currentMovieIndex) {
      if (flushedMovieIndices.has(movieIndex)) {
        throw new Error(
          'title.principals.tsv não está agrupado por tconst como esperado: ' +
          `${row.tconst} reapareceu depois de já ter sido processado. O script assume que ` +
          'todas as linhas de um mesmo tconst são consecutivas no arquivo.',
        )
      }
      flushCurrentMovie()
      currentMovieIndex = movieIndex
    }

    let actorIndex = actorIndexByNconst.get(row.nconst)
    if (actorIndex === undefined) {
      actorIndex = actorNconstById.length
      actorIndexByNconst.set(row.nconst, actorIndex)
      actorNconstById.push(row.nconst)
    }
    currentCastSet.add(actorIndex)
  })
  flushCurrentMovie()

  const actorNameById = new Array(actorNconstById.length)
  const actorBirthYearById = new Array(actorNconstById.length)

  await readTsv(resolveRawFile('name.basics'), (row) => {
    const actorIndex = actorIndexByNconst.get(row.nconst)
    if (actorIndex === undefined) return
    actorNameById[actorIndex] = row.primaryName
    if (row.birthYear && row.birthYear !== NULL_FIELD) {
      actorBirthYearById[actorIndex] = row.birthYear
    }
  })

  return {
    actorNconstById,
    actorNameById,
    actorBirthYearById,
    movieTconstById,
    movieTitleById,
    pairs,
  }
}

function writeChunk(out, chunk) {
  return new Promise((resolve, reject) => {
    const ok = out.write(chunk, (error) => {
      if (error) reject(error)
    })
    if (ok) resolve()
    else out.once('drain', resolve)
  })
}

async function writeDataset(out, indices) {
  const { actorNconstById, actorNameById, actorBirthYearById, movieTconstById, movieTitleById, pairs } = indices

  await writeChunk(out, '{"actors":[')
  for (let i = 0; i < actorNconstById.length; i++) {
    if (i > 0) await writeChunk(out, ',')
    const actor = { id: actorNconstById[i], name: actorNameById[i] ?? actorNconstById[i] }
    if (actorBirthYearById[i] !== undefined) actor.birthYear = actorBirthYearById[i]
    await writeChunk(out, JSON.stringify(actor))
  }
  await writeChunk(out, '],"coActing":[')

  let pairCount = 0
  for (const [a, inner] of pairs) {
    for (const [b, value] of inner) {
      if (pairCount > 0) await writeChunk(out, ',')
      const movieIndices = Array.isArray(value) ? value : [value]
      const movies = movieIndices.map((movieIndex) => ({
        id: movieTconstById[movieIndex],
        title: movieTitleById[movieIndex],
      }))
      const entry = [actorNconstById[a], actorNconstById[b], movies]
      await writeChunk(out, JSON.stringify(entry))
      pairCount++
    }
  }
  await writeChunk(out, ']}')

  return pairCount
}

async function main() {
  const indices = await buildIndices()

  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  const out = fs.createWriteStream(outputPath, { encoding: 'utf8' })
  const pairCount = await writeDataset(out, indices)
  await new Promise((resolve, reject) => {
    out.end((error) => (error ? reject(error) : resolve()))
  })

  console.log(
    `Gerado ${path.relative(rootDir, outputPath)}: ${indices.actorNconstById.length} atores, ` +
    `${pairCount} pares com coatuação.`,
  )
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
