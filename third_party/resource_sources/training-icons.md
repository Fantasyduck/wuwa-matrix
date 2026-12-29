# 共鸣者养成技能图标

图标为《鸣潮》游戏资源，版权归库洛游戏及相关权利人。本工具为非官方玩家工具。

图标对应关系来自 Nanoka 4.0 的[公开角色图鉴](https://ww.nanoka.cc/)，使用本地快照 `_数据管线/raw/character_details_4.0/{id}.json` 的 `SkillTrees` 中各项的 `Skill.Type` 与 `Skill.Icon`。图片原文件来自 [Nanoka 公开资源目录](https://static.nanoka.cc/assets/ww/UIResources/Common/Atlas/SkillIcon/SkillIconNor/SP_IconNorKnife.webp)。技能等级由账号数据单独提供。

`data/training_icons.js` 按角色编号索引，图标顺序为常态攻击、共鸣技能、共鸣回路、共鸣解放、变奏技能。67 位角色的 335 个位置共享 257 张本地 WebP 图片。网站和直接打开的 HTML 文件均使用 `assets/skill/` 下的相对路径。

在项目根目录执行 `python -B _数据管线/build/build_training_icons.py --check` 可离线核对图片和索引。省略 `--check` 会补齐缺失图片并更新索引。下载首选 Nanoka，无法取得时按项目来源配置依次尝试 Wuther 和 Encore。缺图会保留空位。
