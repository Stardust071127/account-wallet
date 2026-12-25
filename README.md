# 账号钱包

记清每个邮箱、手机号注册或绑定了哪些网站和 App。换号、保号、注销旧号时，不再漏掉任何一个账号。

数据**只保存在你自己的设备上**，没有服务器；可以导出密码加密的备份。

## 功能

- **卡包**：每个邮箱、手机号是一张卡，手机号做成 SIM 卡样式，左右滑动、排序
- **点选添加**：内置 90 个常用网站 / App，多选后选号码，同一网站可记多个账号
- **网站视图 / 关系图**：按网站看绑了哪些号码；关系图自动连线，点击高亮、双击聚焦
- **换号助手**：把旧号上的绑定按优先级逐个迁到新号，带进度和撤销
- **保号提醒**：记录月租和保号日期，到期前提醒
- **风险提示**：停用 / 注销的号码上还挂着绑定时警告（防二次放号）
- **隐私模式**：号码、账号名打码显示
- **备份**：AES-256-GCM 加密导出，合并或覆盖导入
- **PWA**：离线可用，可装到手机桌面

## 开发

需要 Node.js 20+。

```bash
npm install
npm run dev        # 开发服务器 http://localhost:5173
npm test           # 单元测试
npm run build      # 类型检查 + 生产构建，输出到 dist/
npm run preview    # 预览生产构建（会启用 Service Worker）
```

## 部署到 GitHub Pages

仓库里已经带了自动部署配置 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：每次推送到 `main` 分支，GitHub 会自动跑测试、构建并发布。

第一次部署：

1. 在 GitHub 新建一个**公开**仓库（例如 `account-wallet`），不要勾选「添加 README」。
2. 在本项目文件夹里提交并推送：
   ```bash
   git add .
   git commit -m "账号钱包 v0.1.0"
   git branch -M main
   git remote add origin https://github.com/你的用户名/account-wallet.git
   git push -u origin main
   ```
3. 打开仓库的 **Settings → Pages**，在 **Build and deployment → Source** 里选 **GitHub Actions**。
4. 到 **Actions** 页面，找到失败的那次「Deploy to GitHub Pages」点 **Re-run all jobs**（第一次推送时 Pages 还没打开，会失败一次）；以后每次推送都会自动部署。
5. 几分钟后访问 `https://你的用户名.github.io/account-wallet/`。手机上用浏览器打开，选「添加到主屏幕」即可像 App 一样使用。

说明：部署上去的只是程序本身。每个人的号码数据只保存在自己设备的浏览器里，不会上传到 GitHub。

## 目录结构

```
src/
  model/        数据模型（纯 TypeScript，不依赖 React，可单测）
    types.ts      类型定义
    reducer.ts    所有数据修改（纯函数）
    selectors.ts  统计、搜索、提醒、风险
    backup.ts     导入导出、加密、数据清洗、合并
    presets.ts    内置网站列表
    format.ts     号码格式化、打码、运营商识别
  store/        IndexedDB 持久化、全局状态、撤销、提示条
  components/   通用组件
  forms/        添加 / 编辑弹层
  views/        卡包、网站、关系图、换号、设置
tests/          单元测试
public/         图标、PWA manifest、Service Worker
docs/ROADMAP.md 可行性分析与路线图
```

## 路线图

见 [docs/ROADMAP.md](docs/ROADMAP.md)。
