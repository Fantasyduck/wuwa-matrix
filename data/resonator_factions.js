// 官网「共鸣者」分组与同组原始大徽记，和资料页里的地区、所属组织分开维护。
// https://mc.kurogames.com/main/#resonators · https://mc.kurogames.com/static4.0/assets/
// 1513 暂未列在官网分组，按官方角色海报上的新联邦徽记及地区补入。
window.RESONATOR_FACTIONS = Object.create(null);
for (const [group, file, ids] of [
  ['未知', 'logo-other-big1-71aa044d.png', [1308,1309,1310,1406,1408,1501,1502,1511,1604,1605]],
  ['瑝珑', 'logo-hl-big1-d1a2da46.png', [1102,1103,1104,1105,1106,1110,1202,1204,1205,1212,1302,1303,1304,1305,1311,1312,1402,1404,1405,1411,1413,1503,1504,1601,1602,1610]],
  ['黑海岸', 'logo-hha-big1-ac99937a.png', [1203,1208,1307,1403,1505,1603]],
  ['拉古那', 'logo-linaxita-big-gradual-3595ff9e.png', [1107,1206,1407,1409,1506,1507,1606,1607]],
  ['七丘', 'logo-qq-big-2f711973.webp', [1207,1306,1410]],
  ['星炬学院', 'logo-xjxy-big-ddbed192.webp', [1210,1508,1509,1510]],
  ['深空联合', 'logo-lhsk-big-e149e131.webp', [1109,1209]],
  ['罗伊族', 'logo-lyr-big-03ab933c.webp', [1412]],
  ['灼樱', 'logo-zy-big-12373a0d.webp', [1108]],
  ['新联邦', 'logo-xlb-big-d9b1d6b1.webp', [1213,1301,1512,1513]],
  ['残星会', 'logo-cxh-big-4e7ed75e.webp', [1608]],
  ['其他', 'unknown-bg-1fbfa8aa.png', [1211]]
]) {
  const faction = {group, mark:'assets/ui/factions/'+file};
  for (const id of ids) window.RESONATOR_FACTIONS[id] = faction;
}
