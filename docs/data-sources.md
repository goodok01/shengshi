# 数据来源与许可

- QQ 音乐呈现各榜的公开名次、简短曲目信息和可读的播放变化，并附榜期及原页。音乐权利及相关素材归原权利方。[公开页面的数据说明](https://y.qq.com/llms-full.txt)
- Apple Music 中国区热门歌曲采用 Apple 公开 RSS，曲库资料采用公开查询结果。歌曲、专辑及艺人链接指向原平台。[Apple RSS](https://rss.marketingtools.apple.com/) · [曲库查询](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/)
- TVmaze 提供节目日期、排期及署名。data/program-schedule.json 和 data/tv-credit-snapshot.json 中来自 TVmaze 的整理数据适用 CC BY-SA 4.0。记录保留原始条目链接。[TVmaze API](https://www.tvmaze.com/api#licensing) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- 中文维基百科访问数据来自 Wikimedia Analytics，统计日使用 UTC，覆盖全球访问。Wikimedia 页面访问数据按 CC0 提供。[数据访问政策](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/access-policy.html)
- ListenBrainz 公开数据代表自愿提交的全球社区收听样本。[ListenBrainz 文档](https://listenbrainz.readthedocs.io/)
- 福建省演出公示与艺人活动使用公开可核查的具体事实和出处。每条记录标注原始发布方，公示场次的状态以原始文件为准。[福建省文化和旅游厅](https://wlt.fujian.gov.cn/zwgk/sjfb/jyxyyh/)
- Tabler Icons 的许可见 [dist/assets/tabler-LICENSE.txt](../dist/assets/tabler-LICENSE.txt)。

数据中的链接和时间戳用于追溯来源。来源失效时页面可展示附采集日期的快照。各平台数据覆盖与计量口径独立，缺失项不作零值填补。

## 全球歌手与录音

站点服务暂时无法读取国际目录时，浏览器可直接向相同公开目录发起无凭据查询。查询词和作品标识会发给对应的公开目录。

- MusicBrainz 提供公开音乐目录。搜索按名称或别名返回档案，作品读取核对录音的艺人署名。MusicBrainz 核心资料采用 CC0；来源条款适用于各自数据。[API](https://musicbrainz.org/doc/MusicBrainz_API) · [数据许可](https://musicbrainz.org/doc/MusicBrainz_Database/License)
- Apple 的公开搜索与查询按商店地区返回档案及作品。地区代码表示该商店；同一平台编号在界面保持相应的商店标识。[iTunes Search API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/)
