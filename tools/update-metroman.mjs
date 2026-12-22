import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

const BASE_URL = 'https://metroman.oss-cn-hangzhou.aliyuncs.com/app/metroman/v26'
const METRICS_FILE = new URL('../public/data/metro-line-metrics.json', import.meta.url)
const STANDARD_FARES_FILE = new URL('../public/data/metro-fares-standard.json', import.meta.url)
const FARE_STATIONS_FILE = new URL('../public/data/metro-fare-stations.json', import.meta.url)
const NETWORK_FILE = new URL('../src/data/metro-network.json', import.meta.url)
const SEARCH_INDEX_FILE = new URL('../src/data/station-search-index.json', import.meta.url)

const SKYSHUTTLE_LINE_ID = 'SZMLYB'
const SAME_LINE_CONNECTION = '0'
// Syllables that are misspelled in stations.csv.
const PINYIN_CORRECTIONS = { 平湖: 'pinghu', 黄阁坑: 'huanggekeng' }

const readJson = async file => JSON.parse(await readFile(file, 'utf8'))
const writeJson = (file, data) => writeFile(file, `${JSON.stringify(data)}\n`)
const download = async url => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return response
}
const normalizeStationName = name => name.replace(/\(.*?\)|（.*?）/g, '').replace(/站$/, '')

const extractMetrics = ({ lines, stops, stations, sections, connections }) => {
  const stopInfo = stops.map(([lineIndex, stationIndex]) => ({
    lineId: lines[lineIndex][1],
    station: normalizeStationName(stations[stationIndex][10])
  }))
  const lineCode = stop => stop.lineId.replace('SZML', '')

  const edges = new Map()
  for (const [, fromStop, toStop, distance, seconds] of sections) {
    const from = stopInfo[fromStop]
    const to = stopInfo[toStop]
    if (from.lineId === SKYSHUTTLE_LINE_ID) continue
    const reverseEdge = edges.get(`${toStop}:${fromStop}`)
    if (reverseEdge) {
      assert.equal(Number(distance), reverseEdge.distanceMeters, `${from.station} <-> ${to.station}: 双向里程不一致`)
      reverseEdge.reverseRunningSeconds = Number(seconds)
      continue
    }
    edges.set(`${fromStop}:${toStop}`, {
      lineCode: lineCode(from),
      from: from.station,
      to: to.station,
      distanceMeters: Number(distance),
      forwardRunningSeconds: Number(seconds)
    })
  }
  for (const edge of edges.values()) {
    assert(edge.reverseRunningSeconds, `${edge.from} <-> ${edge.to}: 缺少反向区间`)
  }

  const transfers = connections
    .filter(([, , type]) => type !== SAME_LINE_CONNECTION)
    .map(([fromStop, toStop, , , , seconds]) => ({ from: stopInfo[fromStop], to: stopInfo[toStop], seconds: Number(seconds) }))
    .filter(({ from, to }) => from.lineId !== SKYSHUTTLE_LINE_ID && to.lineId !== SKYSHUTTLE_LINE_ID)
    .map(({ from, to, seconds }) => {
      assert.equal(from.station, to.station, '换乘两端的站名不一致')
      return { station: from.station, fromLineCode: lineCode(from), toLineCode: lineCode(to), seconds }
    })

  return { edges: [...edges.values()], transfers }
}

const extractSearchIndex = (stations, stationNames) => {
  const entries = new Map()
  for (const station of stations) {
    const name = normalizeStationName(station[10])
    if (!stationNames.has(name) || entries.has(name)) continue
    entries.set(name, { name, full: PINYIN_CORRECTIONS[name] ?? station[6], initials: station[7] })
  }
  return [...entries.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}

const versionList = await (await download(`${BASE_URL}/version.txt`)).text()
const version = versionList.match(/^shenzhen,(\d{8}),/m)?.[1]
if (!version) throw new Error('version.txt中没有深圳数据包')

const currentVersion = (await readJson(METRICS_FILE)).dataVersion
if (version === currentVersion && !process.argv.includes('--force')) {
  console.log(`数据已是最新版本${version}`)
  process.exit()
}

const workDir = await mkdtemp(path.join(tmpdir(), 'metroman-'))
try {
  const archive = path.join(workDir, 'data.zip')
  await writeFile(archive, new Uint8Array(await (await download(`${BASE_URL}/shenzhen/${version}.zip`)).arrayBuffer()))
  const readRows = file => execFileSync('unzip', ['-p', archive, `${version}/${file}`], { encoding: 'utf8', maxBuffer: Infinity })
    .split(/\r?\n/)
    .filter(Boolean)
    .map(row => row.split(','))

  const stations = readRows('stations.csv')
  const metrics = extractMetrics({
    lines: readRows('lines.csv'),
    stops: readRows('stops.csv'),
    stations,
    sections: readRows('sections.csv'),
    connections: readRows('connections.csv')
  })

  // The map layout and the business fares are maintained outside MetroMan, so a
  // change in the network has to be handled by hand before the data can be used.
  const network = await readJson(NETWORK_FILE)
  const mapStations = new Set(network.l.flatMap(line => line.st.map(station => normalizeStationName(station.n))))
  const metricStations = new Set(metrics.edges.flatMap(edge => [edge.from, edge.to]))
  assert.deepEqual([...metricStations].sort(), [...mapStations].sort(), '站点与metro-network.json不一致，需要先更新线路图')

  const [, , fareStationIndexes, fareFile] = readRows('fares.csv').find(([id]) => id === 'metro')
  const fareStations = (await readJson(FARE_STATIONS_FILE)).stations
  assert.deepEqual(
    fareStationIndexes.split('|').map(index => normalizeStationName(stations[index][10])),
    fareStations.map(station => normalizeStationName(station.name)),
    '票价站点顺序与metro-fare-stations.json不一致，需要同步更新商务座票价'
  )
  const matrix = readRows(fareFile).map(row => row.map(Number))
  assert(
    matrix.length === fareStations.length && matrix.every(row => row.length === fareStations.length && row.every(fare => fare > 0)),
    '普通车厢票价矩阵不完整'
  )

  await writeJson(METRICS_FILE, { dataVersion: version, ...metrics })
  await writeJson(STANDARD_FARES_FILE, { matrix })
  await writeFile(SEARCH_INDEX_FILE, `${JSON.stringify({ stations: extractSearchIndex(stations, mapStations) }, null, 2)}\n`)
  console.log(`已从${currentVersion}更新到${version}：${metrics.edges.length}个区间，${metrics.transfers.length}条换乘`)
} finally {
  await rm(workDir, { recursive: true })
}
