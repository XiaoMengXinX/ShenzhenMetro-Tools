# MetroMan深圳数据包

## 获取方式

数据包公开存放在`https://metroman.oss-cn-hangzhou.aliyuncs.com/app/metroman/v26/`：

- `version.txt`：每行格式为`城市,版本,字节数`，深圳对应`shenzhen`。
- `shenzhen/<版本>.zip`：深圳数据包，文件都放在`<版本>/`目录下。

CSV没有表头，以逗号分隔，文件之间用从0开始的行号互相引用。

## 本项目使用的文件

| 文件 | 使用的列（从0开始） |
|---|---|
| `lines.csv` | 1：线路ID，例如`SZML01`。`SZML02`是2号线与8号线的贯通线路，`SZMLYB`是坪山云巴 |
| `stations.csv` | 6：拼音，7：拼音首字母，10：简体中文站名 |
| `stops.csv` | 0：线路行号，1：站点行号。每行是一个站点在一条线路上的停靠点 |
| `sections.csv` | 0：线路行号，1：起点停靠点行号，2：终点停靠点行号，3：里程（米），4：运行时间（秒）。每个方向一行 |
| `connections.csv` | 0：起点停靠点行号，1：终点停靠点行号，2：类型，5：耗时（秒）。每个方向一行 |
| `fares.csv` | 0：方案ID，2：票价矩阵的站点行号顺序，3：票价矩阵文件。地铁对应`metro` |
| `fare_metro.csv` | 普通车厢票价矩阵（元） |

`connections.csv`的类型`0`是停靠点到自身的连接，其余都是换乘。从数据看，`1`是60秒的同台换乘，`2`是普通站内换乘，`3`是湖贝、福田口岸、红岭南和坪山的步行换乘。

运行时间的精度是分钟。时刻表在二进制文件`engine.dat`中，本项目没有使用。

## 更新数据

```sh
npm run update:metroman
```

`tools/update-metroman.mjs`会比较线上版本与`metro-line-metrics.json`中的`dataVersion`，有新版本时下载并生成以下文件。修改脚本后可以加`-- --force`，用当前版本重新生成。脚本依赖系统的`unzip`命令。

- `public/data/metro-line-metrics.json`：区间里程、双向运行时间和换乘时间，不含坪山云巴。
- `public/data/metro-fares-standard.json`：普通车厢票价。
- `src/data/station-search-index.json`：站名拼音索引。脚本中的`PINYIN_CORRECTIONS`用于修正源数据的拼写错误。

`.github/workflows/update-metroman.yml`每周一10:00（北京时间）运行同一个脚本，数据有变化时创建PR。

## 需要手动维护的数据

MetroMan不提供以下数据，站点变化时需要手动更新：

- `src/data/metro-network.json`：线路图坐标和线路信息，来自高德地铁图。只保留界面用到的字段：线路的`ls`（ID）、`ln`（编号）、`kn`（名称）、`cl`（颜色）、`c`（走线坐标）和`st`（站点），站点的`n`（站名）、`en`（英文名）、`p`（坐标）和`lg`（标签方向）。新增线路还要在`src/main.jsx`的`OFFICIAL_LINE_LABEL_POSITIONS`中添加标签位置。
- `public/data/metro-fare-stations.json`、`public/data/metro-fares-business.json`：票价站点顺序和商务座票价，来自深圳地铁票价表。普通车厢和商务座共用同一套站点顺序。

站点与线路图不一致，或票价站点顺序发生变化时，脚本会报错退出，不写入任何文件。
