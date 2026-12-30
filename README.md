# blind-book

@DaliFight（大力）的手绘水彩一页纸书单图鉴。每本书一张 2560×1440 的宽屏图，把论点、盲区和带走的收获画在同一页上。

## 本地运行

```bash
npm install
npm run dev
```

开发服务器默认在 `http://127.0.0.1:4173`。

## Vercel 部署

这是一个标准 Vite 静态站点：

- Build Command: `npm run build`
- Output Directory: `dist`
- Install Command: `npm install`

`vercel.json` 已包含 `/book/:id` 到 `/index.html` 的 SPA 回退。`/images/*` 和 `/catalog.json` 会按静态文件直接提供。

## 如何新增第 33 册及之后

图鉴完全由静态数据驱动，加书不需要改页面代码：

1. 把缩略图放到 `public/images/thumb/33.webp`（建议 1600×900）。
2. 把无损高清 PNG 放到 `public/images/full/33.png`（2560×1440）。
3. 在 `public/catalog.json` 末尾追加一条记录，字段与现有条目保持一致：

```json
{
  "id": "33",
  "no": 33,
  "title": "《书名》",
  "author": "作者",
  "year": "2026",
  "orig": "Original Title",
  "category": "思维模型",
  "thesis": "一句话论点。",
  "context": ["背景段落一", "背景段落二"],
  "quotes": ["摘句一", "摘句二"],
  "gets": ["收获一", "收获二", "收获三"],
  "get_note": "收束一句。",
  "link": "",
  "addedDate": "2026-12-31",
  "fullImage": "images/full/33.png",
  "thumbImage": "images/thumb/33.webp"
}
```

`category` 请使用现有分类之一：`交易与决策`、`思维模型`、`社会与技术`、`认知与哲学`、`个人成长`。若出现新分类，筛选条会自动把它加进去。

单册分享地址为 `/book/33`，也兼容 `/?book=33`。
